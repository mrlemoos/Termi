use eframe::egui::{self, Color32, Pos2, Rect, Vec2};

#[cfg(target_os = "macos")]
pub fn blur(effect: &mut Option<objc2::rc::Retained<objc2_app_kit::NSVisualEffectView>>, frame: &eframe::Frame, enabled: bool, curved: bool) {
    use objc2::{MainThreadMarker, MainThreadOnly};
    use objc2_app_kit::{NSAutoresizingMaskOptions, NSView, NSVisualEffectBlendingMode, NSVisualEffectMaterial, NSVisualEffectState, NSVisualEffectView, NSWindowOrderingMode};
    use raw_window_handle::{HasWindowHandle, RawWindowHandle};
    if !enabled {
        if let Some(view) = effect.take() {
            view.removeFromSuperview();
        }
        return;
    }
    if effect.is_none() {
        let Some(mtm) = MainThreadMarker::new() else { return };
        let Ok(handle) = frame.window_handle() else { return };
        let RawWindowHandle::AppKit(handle) = handle.as_raw() else { return };
        // Frame owns this live NSView; access stays on the main thread.
        let content = unsafe { &*handle.ns_view.as_ptr().cast::<NSView>() };
        let (Some(window), Some(parent)) = (content.window(), unsafe { content.superview() }) else { return };
        let view = NSVisualEffectView::initWithFrame(NSVisualEffectView::alloc(mtm), content.frame());
        view.setMaterial(NSVisualEffectMaterial::HUDWindow);
        view.setBlendingMode(NSVisualEffectBlendingMode::BehindWindow);
        view.setState(NSVisualEffectState::Active);
        view.setAutoresizingMask(NSAutoresizingMaskOptions::ViewWidthSizable | NSAutoresizingMaskOptions::ViewHeightSizable);
        // Winit casts window.contentView() to WinitView. Never replace it.
        parent.addSubview_positioned_relativeTo(&view, NSWindowOrderingMode::Below, Some(content));
        debug_assert!(window.contentView().is_some_and(|v| std::ptr::eq::<NSView>(&*v, content)));
        *effect = Some(view);
    }
    if let Some(view) = effect {
        let size = view.bounds().size;
        if !curved {
            view.setMaskImage(None);
        } else if size.width > 0.0 && size.height > 0.0
            && view.maskImage().is_none_or(|image| image.size() != size)
        {
            view.setMaskImage(Some(&blur_mask(size)));
        }
    }
}

#[cfg(target_os = "macos")]
fn blur_mask(size: objc2_foundation::NSSize) -> objc2::rc::Retained<objc2_app_kit::NSImage> {
    use objc2_app_kit::{NSBezierPath, NSColor, NSImage};
    use objc2_foundation::{NSPoint, NSRect};
    let points = crate::crt::screen_outline(egui::vec2(size.width as f32, size.height as f32));
    let draw = block2::RcBlock::new(move |_: NSRect| {
        let path = NSBezierPath::bezierPath();
        for (i, point) in points.iter().enumerate() {
            let point = NSPoint::new(point.x as f64, point.y as f64);
            if i == 0 { path.moveToPoint(point); } else { path.lineToPoint(point); }
        }
        path.closePath();
        NSColor::whiteColor().setFill();
        path.fill();
        objc2::runtime::Bool::YES
    });
    NSImage::imageWithSize_flipped_drawingHandler(size, false, &draw)
}

fn light(time: f64) -> Vec2 {
    let phase = (time * 0.18) as f32;
    egui::vec2(0.5 + 0.32 * phase.sin(), 0.5 + 0.24 * (phase * 2.0).sin())
}

pub fn paint(painter: &egui::Painter, rect: Rect, time: f64, bright: bool, opacity: f32, palette: Option<[[u8; 3]; 3]>) {
    let centre = light(time);
    let base = if bright { [226.0, 229.0, 239.0] } else { [20.0, 25.0, 39.0] };
    let mut mesh = egui::Mesh::default();
    const STEPS: u32 = 32;
    for y in 0..=STEPS {
        for x in 0..=STEPS {
            let uv = egui::vec2(x as f32 / STEPS as f32, y as f32 / STEPS as f32);
            let delta = uv - centre;
            let glow = (-8.0 * delta.length_sq()).exp();
            let tint = if let Some(colours) = palette {
                let phase = (time * 0.18) as f32;
                let mut tint = [0.0; 3];
                for (i, colour) in colours.iter().enumerate() {
                    let angle = phase + i as f32 * std::f32::consts::TAU / 3.0;
                    let centre = egui::vec2(0.5 + 0.32 * angle.sin(), 0.5 + 0.24 * angle.cos());
                    let weight = (-8.0 * (uv - centre).length_sq()).exp() / 3.0;
                    for channel in 0..3 {
                        tint[channel] += colour[channel] as f32 * 0.45 * weight;
                    }
                }
                tint
            } else { [55.0 * glow, 43.0 * glow, 105.0 * glow] };
            let colour = Color32::from_rgba_unmultiplied(
                (base[0] + tint[0]) as u8,
                (base[1] + tint[1]) as u8,
                (base[2] + tint[2]) as u8,
                (opacity * 255.0).round() as u8,
            );
            mesh.colored_vertex(Pos2::new(rect.left() + uv.x * rect.width(), rect.top() + uv.y * rect.height()), colour);
            if x < STEPS && y < STEPS {
                let i = y * (STEPS + 1) + x;
                mesh.add_triangle(i, i + 1, i + STEPS + 1);
                mesh.add_triangle(i + 1, i + STEPS + 2, i + STEPS + 1);
            }
        }
    }
    painter.add(mesh);
}

fn chip_fill(bright: bool, selected: bool) -> Color32 {
    if bright {
        Color32::from_rgba_unmultiplied(255, 255, 255, if selected { 198 } else { 124 })
    } else if selected {
        Color32::from_rgba_unmultiplied(232, 238, 255, 96)
    } else {
        Color32::from_rgba_unmultiplied(255, 255, 255, 44)
    }
}

/// Frosted strip. Alpha falls off toward the bottom so the terminal shows through.
pub fn bar(painter: &egui::Painter, rect: Rect, bright: bool) {
    let mut mesh = egui::Mesh::default();
    const STEPS: u32 = 24;
    let frost = if bright { 170.0 } else { 64.0 };
    for y in 0..=STEPS {
        for x in 0..=STEPS {
            let v = y as f32 / STEPS as f32;
            let alpha = (frost * (1.0 - v).powf(1.35)).clamp(0.0, 220.0);
            let colour = Color32::from_rgba_unmultiplied(236, 240, 255, alpha as u8);
            mesh.colored_vertex(Pos2::new(rect.left() + x as f32 / STEPS as f32 * rect.width(), rect.top() + v * rect.height()), colour);
            if x < STEPS && y < STEPS {
                let i = y * (STEPS + 1) + x;
                mesh.add_triangle(i, i + 1, i + STEPS + 1);
                mesh.add_triangle(i + 1, i + STEPS + 2, i + STEPS + 1);
            }
        }
    }
    painter.add(mesh);
}

/// One tab capsule.
pub fn chip(painter: &egui::Painter, rect: Rect, bright: bool, selected: bool) {
    let radius = rect.height() * 0.5;
    painter.rect_filled(rect.translate(egui::vec2(0.0, 1.0)), radius, Color32::from_black_alpha(if selected { 70 } else { 34 }));
    painter.rect_filled(rect, radius, chip_fill(bright, selected));
    let lip = Rect::from_min_max(rect.min + egui::vec2(radius * 0.5, 1.0), Pos2::new(rect.max.x - radius * 0.5, rect.min.y + 2.0));
    painter.rect_filled(lip, 1.0, Color32::from_white_alpha(if selected { 180 } else { 84 }));
    let rim = if bright {
        Color32::from_white_alpha(if selected { 230 } else { 150 })
    } else {
        Color32::from_white_alpha(if selected { 128 } else { 58 })
    };
    painter.rect_stroke(rect, radius, egui::Stroke::new(1.0, rim), egui::StrokeKind::Inside);
}

#[cfg(test)]
mod tests {
    #[cfg(target_os = "macos")]
    #[test]
    fn native_blur_mask_keeps_crt_corners_clear_at_each_size() {
        use objc2::AllocAnyThread;
        use objc2_app_kit::NSBitmapImageRep;
        use objc2_foundation::NSSize;
        for (width, height) in [(480, 240), (1200, 600), (600, 900)] {
            let mask = super::blur_mask(NSSize::new(width as f64, height as f64));
            let data = mask.TIFFRepresentation().expect("mask must rasterise");
            let bitmap = NSBitmapImageRep::initWithData(NSBitmapImageRep::alloc(), &data).unwrap();
            let alpha = |x, y| bitmap.colorAtX_y(x, y).unwrap().alphaComponent();
            assert_eq!(alpha(0, 0), 0.0, "window corner must reveal desktop");
            assert_eq!(alpha(width / 50, height / 50), 0.0, "curved border must reveal desktop");
            assert_eq!(alpha(width / 2, height / 2), 1.0, "screen must retain native blur");
        }
    }

    use super::*;

    #[test]
    fn opacity_controls_only_background_alpha() {
        for (opacity, alpha) in [(0.0, 0), (0.5, 128), (1.0, 255)] {
            let ctx = egui::Context::default();
            let mut output = ctx.run_ui(Default::default(), |ui| {
                paint(&ui.ctx().layer_painter(egui::LayerId::background()), Rect::from_min_size(Pos2::ZERO, egui::vec2(100.0, 100.0)), 0.0, false, opacity, None);
            });
            let egui::Shape::Mesh(mesh) = &output.shapes[0].shape else { panic!("expected glass mesh") };
            assert!(mesh.vertices.iter().all(|v| v.color.a() == alpha));
            output.textures_delta.clear();
        }
    }

    #[test]
    fn artwork_light_moves_without_changing_opacity_or_base_channels() {
        let render = |time| {
            let ctx = egui::Context::default();
            let mut output = ctx.run_ui(Default::default(), |ui| {
                paint(ui.painter(), Rect::from_min_size(Pos2::ZERO, egui::vec2(100.0, 100.0)),
                    time, false, 1.0, Some([[255, 0, 0]; 3]));
            });
            let egui::Shape::Mesh(mesh) = &output.shapes[0].shape else { panic!("expected glass mesh") };
            let colours: Vec<_> = mesh.vertices.iter().map(|v| v.color).collect();
            output.textures_delta.clear();
            colours
        };
        let first = render(0.0);
        assert!(first.iter().all(|c| c.a() == 255 && c.g() == 25 && c.b() == 39));
        assert!(first.iter().any(|c| c.r() > 20));
        assert_ne!(first, render(5.0));
    }

    #[test]
    fn selected_chip_is_frosted_not_solid() {
        for bright in [false, true] {
            let on = chip_fill(bright, true).a();
            let off = chip_fill(bright, false).a();
            assert!(on > off, "bright={bright}");
            assert!(on < 255, "bright={bright}");
        }
        assert!(chip_fill(true, true).a() > chip_fill(false, true).a());
    }

    #[test]
    fn bar_frost_is_even_and_fades_down() {
        let rect = Rect::from_min_size(Pos2::ZERO, egui::vec2(200.0, 48.0));
        let ctx = egui::Context::default();
        let mut output = ctx.run_ui(Default::default(), |ui| {
            bar(&ui.painter(), rect, false);
        });
        let egui::Shape::Mesh(mesh) = &output.shapes[0].shape else { panic!("expected glass mesh") };
        let top: Vec<u8> = mesh.vertices.iter().filter(|v| v.pos.y == rect.top()).map(|v| v.color.a()).collect();
        let bottom_clear = mesh.vertices.iter().filter(|v| v.pos.y == rect.bottom()).all(|v| v.color.a() == 0);
        output.textures_delta.clear();
        assert!(top.len() > 2 && top.windows(2).all(|pair| pair[0] == pair[1]), "highlight should not sit in one place");
        assert!(top[0] > 40);
        assert!(bottom_clear);
    }

    #[test]
    fn light_moves_in_a_bounded_wave() {
        assert_eq!(light(0.0), egui::vec2(0.5, 0.5));
        assert_ne!(light(0.0), light(5.0));
        for t in 0..1000 {
            let p = light(t as f64);
            assert!((0.17..=0.83).contains(&p.x));
            assert!((0.25..=0.75).contains(&p.y));
        }
    }
}
