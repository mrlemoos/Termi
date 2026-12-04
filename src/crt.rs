//! Render egui into a texture, then apply a stationary CRT pass.

use std::sync::{Arc, Mutex};

use eframe::{egui, egui_wgpu, wgpu};
use egui_wgpu::{CallbackResources, CallbackTrait, ScreenDescriptor};

const FORMAT: wgpu::TextureFormat = wgpu::TextureFormat::Rgba8Unorm;
const CONFIG: &str = "termi-crt";

#[derive(Clone, Copy, Default)]
struct Config {
    enabled: bool,
    clear: [f32; 4],
}

pub fn configure(ctx: &egui::Context, enabled: bool, clear: [f32; 4]) {
    ctx.data_mut(|d| d.insert_temp(egui::Id::new(CONFIG), Config { enabled, clear }));
}

pub fn install(ctx: &egui::Context, state: &egui_wgpu::RenderState) {
    ctx.add_plugin(Filter {
        device: state.device.clone(),
        queue: state.queue.clone(),
        gpu: Arc::new(Mutex::new(Gpu::new(&state.device, state.target_format))),
        active: false,
    });
}

struct Filter {
    device: wgpu::Device,
    queue: wgpu::Queue,
    gpu: Arc<Mutex<Gpu>>,
    active: bool,
}

// Output coordinates to source coordinates. Keep in sync with curved_uv in crt.wgsl.
fn source_position(position: egui::Pos2, rect: egui::Rect) -> egui::Pos2 {
    let p = ((position - rect.min) / rect.size() * 2.0 - egui::Vec2::splat(1.0)) * 1.035;
    let warped = egui::vec2(
        p.x * (1.0 + 0.075 * p.y * p.y),
        p.y * (1.0 + 0.055 * p.x * p.x),
    );
    rect.min + (warped * 0.5 + egui::Vec2::splat(0.5)) * rect.size()
}

/// Native blur follows the same inverse warp as the shader and pointer input.
pub(crate) fn screen_outline(size: egui::Vec2) -> Vec<egui::Pos2> {
    let rect = egui::Rect::from_min_size(egui::Pos2::ZERO, size);
    let centre = rect.center();
    (0..256).map(|i| {
        let edge = i / 64;
        let t = (i % 64) as f32 / 64.0;
        let uv = match edge {
            0 => egui::vec2(t, 0.0),
            1 => egui::vec2(1.0, t),
            2 => egui::vec2(1.0 - t, 1.0),
            _ => egui::vec2(0.0, 1.0 - t),
        };
        let direction = rect.min + uv * size - centre;
        let (mut inside, mut outside) = (0.0, 1.0);
        for _ in 0..24 {
            let middle = (inside + outside) * 0.5;
            if rect.contains(source_position(centre + direction * middle, rect)) {
                inside = middle;
            } else {
                outside = middle;
            }
        }
        centre + direction * inside
    }).collect()
}

impl egui::plugin::Plugin for Filter {
    fn debug_name(&self) -> &'static str {
        "termi CRT"
    }

    fn input_hook(&mut self, ctx: &egui::Context, input: &mut egui::RawInput) {
        if !self.active {
            return;
        }
        let rect = input.screen_rect.unwrap_or_else(|| ctx.viewport_rect());
        if rect.width() <= 0.0 || rect.height() <= 0.0 {
            return;
        }
        for event in &mut input.events {
            match event {
                egui::Event::PointerMoved(pos)
                | egui::Event::PointerButton { pos, .. }
                | egui::Event::Touch { pos, .. } => *pos = source_position(*pos, rect),
                _ => {}
            }
        }
    }

    fn output_hook(&mut self, ctx: &egui::Context, output: &mut egui::FullOutput) {
        let config = ctx
            .data(|d| d.get_temp::<Config>(egui::Id::new(CONFIG)))
            .unwrap_or_default();
        let mut gpu = self.gpu.lock().unwrap();
        // Keep the font atlas current while bypassed, including font and scale changes.
        for (id, images) in &output.textures_delta.set {
            for image in images {
                gpu.renderer
                    .update_texture(&self.device, &self.queue, *id, image);
            }
        }
        let rect = ctx.viewport_rect();
        // Leave foreign callbacks with their original renderer and resources.
        let supported = output.shapes.iter().all(|s| !has_callback(&s.shape));
        self.active = config.enabled && supported && rect.width() > 0.0 && rect.height() > 0.0;
        if !self.active {
            for id in &output.textures_delta.free {
                gpu.renderer.free_texture(id);
            }
            gpu.target = None;
            return;
        }
        drop(gpu);
        let jobs = ctx.tessellate(std::mem::take(&mut output.shapes), output.pixels_per_point);
        output.shapes.push(egui::epaint::ClippedShape {
            clip_rect: rect,
            shape: egui_wgpu::Callback::new_paint_callback(
                rect,
                Frame {
                    gpu: self.gpu.clone(),
                    jobs,
                    free: output.textures_delta.free.iter().copied().collect(),
                    clear: config.clear,
                },
            )
            .into(),
        });
    }
}

fn has_callback(shape: &egui::Shape) -> bool {
    match shape {
        egui::Shape::Callback(_) => true,
        egui::Shape::Vec(shapes) => shapes.iter().any(has_callback),
        _ => false,
    }
}

struct Target {
    size: [u32; 2],
    view: wgpu::TextureView,
    bind_group: wgpu::BindGroup,
}

struct Gpu {
    renderer: egui_wgpu::Renderer,
    pipeline: wgpu::RenderPipeline,
    sampler: wgpu::Sampler,
    target: Option<Target>,
}

impl Gpu {
    fn new(device: &wgpu::Device, format: wgpu::TextureFormat) -> Self {
        let shader = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some("CRT"),
            source: wgpu::ShaderSource::Wgsl(include_str!("crt.wgsl").into()),
        });
        let pipeline = device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some("CRT"),
            layout: None,
            vertex: wgpu::VertexState {
                module: &shader,
                entry_point: Some("vertex"),
                compilation_options: Default::default(),
                buffers: &[],
            },
            primitive: Default::default(),
            depth_stencil: None,
            multisample: Default::default(),
            fragment: Some(wgpu::FragmentState {
                module: &shader,
                entry_point: Some(if format.is_srgb() {
                    "fragment_linear"
                } else {
                    "fragment"
                }),
                compilation_options: Default::default(),
                targets: &[Some(wgpu::ColorTargetState {
                    format,
                    blend: None,
                    write_mask: wgpu::ColorWrites::ALL,
                })],
            }),
            multiview_mask: None,
            cache: None,
        });
        Self {
            renderer: egui_wgpu::Renderer::new(device, FORMAT, Default::default()),
            pipeline,
            sampler: device.create_sampler(&wgpu::SamplerDescriptor {
                label: Some("CRT"),
                mag_filter: wgpu::FilterMode::Linear,
                min_filter: wgpu::FilterMode::Linear,
                ..Default::default()
            }),
            target: None,
        }
    }

    fn resize(&mut self, device: &wgpu::Device, size: [u32; 2]) {
        if self.target.as_ref().is_some_and(|t| t.size == size) {
            return;
        }
        let texture = device.create_texture(&wgpu::TextureDescriptor {
            label: Some("CRT source"),
            size: wgpu::Extent3d {
                width: size[0],
                height: size[1],
                depth_or_array_layers: 1,
            },
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: FORMAT,
            usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::TEXTURE_BINDING,
            view_formats: &[],
        });
        let view = texture.create_view(&Default::default());
        let bind_group = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("CRT source"),
            layout: &self.pipeline.get_bind_group_layout(0),
            entries: &[
                wgpu::BindGroupEntry {
                    binding: 0,
                    resource: wgpu::BindingResource::TextureView(&view),
                },
                wgpu::BindGroupEntry {
                    binding: 1,
                    resource: wgpu::BindingResource::Sampler(&self.sampler),
                },
            ],
        });
        self.target = Some(Target {
            size,
            view,
            bind_group,
        });
    }
}

struct Frame {
    gpu: Arc<Mutex<Gpu>>,
    jobs: Vec<egui::ClippedPrimitive>,
    free: Vec<egui::TextureId>,
    clear: [f32; 4],
}

impl CallbackTrait for Frame {
    fn prepare(
        &self,
        device: &wgpu::Device,
        queue: &wgpu::Queue,
        screen: &ScreenDescriptor,
        encoder: &mut wgpu::CommandEncoder,
        _: &mut CallbackResources,
    ) -> Vec<wgpu::CommandBuffer> {
        let mut gpu = self.gpu.lock().unwrap();
        if screen.size_in_pixels.contains(&0) {
            gpu.target = None;
            return Vec::new();
        }
        gpu.resize(device, screen.size_in_pixels);
        let commands = gpu
            .renderer
            .update_buffers(device, queue, encoder, &self.jobs, screen);
        {
            let target = gpu.target.as_ref().unwrap();
            let mut pass = encoder
                .begin_render_pass(&wgpu::RenderPassDescriptor {
                    label: Some("CRT source"),
                    color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                        view: &target.view,
                        depth_slice: None,
                        resolve_target: None,
                        ops: wgpu::Operations {
                            load: wgpu::LoadOp::Clear(wgpu::Color {
                                r: self.clear[0] as f64,
                                g: self.clear[1] as f64,
                                b: self.clear[2] as f64,
                                a: self.clear[3] as f64,
                            }),
                            store: wgpu::StoreOp::Store,
                        },
                    })],
                    ..Default::default()
                })
                .forget_lifetime();
            gpu.renderer.render(&mut pass, &self.jobs, screen);
        }
        for id in &self.free {
            gpu.renderer.free_texture(id);
        }
        commands
    }

    fn paint(
        &self,
        _: egui::PaintCallbackInfo,
        pass: &mut wgpu::RenderPass<'static>,
        _: &CallbackResources,
    ) {
        let gpu = self.gpu.lock().unwrap();
        if let Some(target) = &gpu.target {
            pass.set_pipeline(&gpu.pipeline);
            pass.set_bind_group(0, &target.bind_group, &[]);
            pass.draw(0..3, 0..1);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn gpu_filter_toggles_resizes_and_keeps_transparency() {
        let state = egui_kittest::wgpu::create_render_state(
            egui_kittest::wgpu::default_wgpu_setup(),
            egui_wgpu::RendererOptions::PREDICTABLE,
        );
        let renderer = egui_kittest::wgpu::WgpuTestRenderer::from_render_state(state.clone());
        let mut h = egui_kittest::Harness::builder()
            .with_size(egui::vec2(480.0, 240.0))
            .renderer(renderer)
            .build_ui_state(
                move |ui, enabled: &mut bool| {
                    if ui.ctx().plugin_opt::<Filter>().is_none() {
                        install(ui.ctx(), &state);
                    }
                    configure(ui.ctx(), *enabled, [0.0; 4]);
                    let painter = ui.painter();
                    painter.rect_filled(
                        ui.max_rect(),
                        0.0,
                        egui::Color32::from_rgba_unmultiplied(12, 18, 15, 160),
                    );
                    for (i, text) in [
                        "termi CRT",
                        "$ cargo build",
                        "    Finished dev profile",
                        "$ echo 'phosphor glow'",
                        "phosphor glow",
                        "$ █",
                    ]
                    .iter()
                    .enumerate()
                    {
                        painter.text(
                            egui::pos2(24.0, 24.0 + i as f32 * 28.0),
                            egui::Align2::LEFT_TOP,
                            text,
                            egui::FontId::monospace(18.0),
                            egui::Color32::from_rgb(125, 235, 155),
                        );
                    }
                },
                false,
            );
        h.run();
        let off = h.render().unwrap();
        *h.state_mut() = true;
        h.run();
        assert!(h.output().shapes.iter().any(|s| has_callback(&s.shape)));
        let on = h.render().unwrap();
        assert_ne!(off, on, "shader must change pixels");
        let a = off.get_pixel(240, 200);
        let b = on.get_pixel(240, 200);
        assert!(b[3] < 255, "glass must stay translucent");
        assert!(
            (a[3] as i32 - b[3] as i32).abs() <= 1,
            "filter must preserve alpha"
        );
        // A flat filter would leave the translucent background at this position.
        // Curvature pulls the corner in farther than the middle of the left edge.
        assert_eq!(
            on.get_pixel(14, 14)[3],
            0,
            "curved corner must reveal the desktop"
        );
        assert_eq!(on.get_pixel(0, 120)[3], 0, "outer window edge must reveal the desktop");
        assert!(
            on.get_pixel(20, 120)[3] < 255,
            "middle of edge must remain inside the picture"
        );
        std::fs::create_dir_all("target/crt-preview").unwrap();
        off.save("target/crt-preview/off.png").unwrap();
        on.save("target/crt-preview/on.png").unwrap();
        *h.state_mut() = false;
        h.run();
        assert!(!h.output().shapes.iter().any(|s| has_callback(&s.shape)));
        assert_eq!(
            off,
            h.render().unwrap(),
            "off must restore the original output"
        );
        // Force font-atlas changes while bypassed before enabling again.
        h.ctx.set_fonts(egui::FontDefinitions::default());
        h.set_pixels_per_point(2.0);
        h.run();
        h.set_size(egui::vec2(600.0, 300.0));
        h.run();
        *h.state_mut() = true;
        h.run();
        let retina = h.render().unwrap();
        assert_eq!(retina.dimensions(), (1200, 600));
        for image in [&on, &retina] {
            let (width, height) = image.dimensions();
            for x in 0..width {
                for y in [0, height - 1] {
                    assert_eq!(image.get_pixel(x, y).0, [0; 4], "top and bottom margins must be transparent");
                }
            }
            for y in 0..height {
                for x in [0, width - 1] {
                    assert_eq!(image.get_pixel(x, y).0, [0; 4], "side margins must be transparent");
                }
            }
        }
        retina.save("target/crt-preview/retina.png").unwrap();
        let pointer = egui::pos2(570.0, 40.0);
        let expected = source_position(pointer, h.ctx.viewport_rect());
        h.input_mut()
            .events
            .push(egui::Event::PointerMoved(pointer));
        h.run();
        assert_eq!(h.ctx.input(|i| i.pointer.hover_pos()), Some(expected));
        assert!(
            expected.distance(pointer) > 5.0,
            "edge clicks need visible correction"
        );
        *h.state_mut() = false;
        h.run();
        h.input_mut()
            .events
            .push(egui::Event::PointerMoved(pointer));
        h.run();
        assert_eq!(h.ctx.input(|i| i.pointer.hover_pos()), Some(pointer));
    }
}
