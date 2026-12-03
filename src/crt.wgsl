@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var source_sampler: sampler;

struct Vertex {
    @builtin(position) position: vec4<f32>,
    @location(0) uv: vec2<f32>,
};

@vertex
fn vertex(@builtin(vertex_index) index: u32) -> Vertex {
    let uv = vec2<f32>(f32((index << 1u) & 2u), f32(index & 2u));
    return Vertex(vec4<f32>(uv * vec2<f32>(2.0, -2.0) + vec2<f32>(-1.0, 1.0), 0.0, 1.0), uv);
}

fn sample_at(uv: vec2<f32>) -> vec4<f32> {
    if any(uv < vec2<f32>(0.0)) || any(uv > vec2<f32>(1.0)) {
        return vec4<f32>(0.0);
    }
    return textureSampleLevel(source, source_sampler, uv, 0.0);
}

// Keep in sync with source_position in crt.rs, including the inset.
fn curved_uv(uv: vec2<f32>) -> vec2<f32> {
    let p = (uv * 2.0 - 1.0) * 1.035;
    return 0.5 + 0.5 * p * (1.0 + vec2<f32>(0.075, 0.055) * p.yx * p.yx);
}

fn crt(in: Vertex) -> vec4<f32> {
    let size = vec2<f32>(textureDimensions(source));
    let texel = 1.0 / size;
    let uv = curved_uv(in.uv);
    if any(uv < vec2<f32>(0.0)) || any(uv > vec2<f32>(1.0)) {
        let window_edge = min(in.uv, 1.0 - in.uv) * size;
        let outline = 0.18 * (1.0 - smoothstep(0.5, 1.5, min(window_edge.x, window_edge.y)));
        return vec4<f32>(vec3<f32>(outline), outline);
    }
    let centre = sample_at(uv);
    // Slight RGB separation grows towards the edges of the curved glass.
    let fringe = texel * vec2<f32>(0.65, 0.15) * (0.25 + length(in.uv * 2.0 - 1.0));
    let phosphor = vec3<f32>(sample_at(uv + fringe).r, centre.g, sample_at(uv - fringe).b);
    // Spread only bright phosphors, leaving dark backgrounds dark.
    var glow = vec3<f32>(0.0);
    for (var y = -2; y <= 2; y += 1) {
        for (var x = -2; x <= 2; x += 1) {
            let offset = vec2<f32>(f32(x), f32(y));
            let weight = exp(-dot(offset, offset) * 0.5);
            let colour = sample_at(uv + offset * texel * 1.5).rgb;
            glow += max(colour - vec3<f32>(0.35), vec3<f32>(0.0)) * weight;
        }
    }
    // Three physical pixels per scanline keeps Retina text legible.
    let scanline = 0.92 + 0.08 * cos(uv.y * size.y * 2.0943951);
    let column = u32(in.position.x) % 3u;
    var mask = vec3<f32>(0.97);
    mask[column] = 1.0;
    let edge = uv * 2.0 - 1.0;
    let vignette = 1.0 - 0.10 * dot(edge * edge, edge * edge);
    let colour = (phosphor + glow * 0.045) * scanline * mask * vignette;
    let distance = min(uv, 1.0 - uv) * size;
    let coverage = smoothstep(0.0, 1.5, min(distance.x, distance.y));
    // Match the source's premultiplied alpha so glass stays translucent.
    return vec4<f32>(min(colour, vec3<f32>(centre.a)) * coverage, centre.a * coverage);
}

@fragment
fn fragment(in: Vertex) -> @location(0) vec4<f32> {
    return crt(in);
}

@fragment
fn fragment_linear(in: Vertex) -> @location(0) vec4<f32> {
    let colour = crt(in);
    let low = colour.rgb / 12.92;
    let high = pow((colour.rgb + 0.055) / 1.055, vec3<f32>(2.4));
    return vec4<f32>(select(high, low, colour.rgb < vec3<f32>(0.04045)), colour.a);
}
