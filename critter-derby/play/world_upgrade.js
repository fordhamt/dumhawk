// AAA 3D World & Shader Parity Module for Critter Derby WebGL2 (/play/ & /settle-it/).
// Keeps derby.wasm 100% deterministic (zero physics or replay changes) while upgrading:
//   1. SKY_FRAG: volumetric 3D sunlit cumulus clouds + 9-biome studio horizon vistas + crisp fog balance
//   2. MESH_FRAG: living multi-layer MAT_ABYSS_CHASM (12) lagoon/cloud/ice/lava/canyon floors + MAT_DIORAMA_WORLD (29)
//   3. Bespoke 2-band 3D VAO diorama islands (replacing raw cone/sphere/box MAT_SCENERY_MATTE draws)
//   4. Suppressing ungrounded flat 2D rim-decor stickers while preserving 100% of gameplay hazards & critters

const PI = Math.PI;

export const RIM_DECOR_ART_IDS = new Set([
  17, 18, 21, 22, 23, 24, 25, 28, 30, 32, 33, 34, 35, 36, 37, 38,
]);

// Vivid studio-art abyss palettes matching V25SetPieceAndChasmRenderer3D.kt & BiomeAtmosphere3D.kt
export const BIOME_ABYSS_COLORS = [
  { deep: [0.18, 0.34, 0.50, 0.98], glow: [1.00, 0.88, 0.68, 0.98], fog: [0.95, 0.80, 0.60] }, // 0 SUNLIT_MAPLE
  { deep: [0.76, 0.40, 0.06, 0.98], glow: [1.00, 0.86, 0.34, 0.98], fog: [0.98, 0.78, 0.36] }, // 1 HONEYCOMB_HIVE
  { deep: [0.06, 0.22, 0.48, 0.98], glow: [0.86, 0.96, 1.00, 0.98], fog: [0.72, 0.90, 0.99] }, // 2 GLACIER_SLIDE
  { deep: [0.05, 0.38, 0.44, 0.98], glow: [0.56, 0.96, 0.94, 0.98], fog: [0.72, 0.93, 0.94] }, // 3 WATERFALL_CANYON
  { deep: [0.11, 0.06, 0.07, 0.98], glow: [1.00, 0.48, 0.08, 0.98], fog: [0.72, 0.32, 0.16] }, // 4 VOLCANO_GAUNTLET
  { deep: [0.16, 0.28, 0.54, 0.98], glow: [0.88, 0.94, 1.00, 0.98], fog: [0.42, 0.62, 0.88] }, // 5 CHRISTMAS_WORKSHOP
  { deep: [0.03, 0.34, 0.62, 0.98], glow: [0.18, 0.90, 0.86, 0.98], fog: [0.46, 0.88, 0.98] }, // 6 OCEAN_REEF
  { deep: [0.06, 0.24, 0.12, 0.98], glow: [0.30, 0.68, 0.24, 0.98], fog: [0.64, 0.88, 0.72] }, // 7 FOREST_CANOPY
  { deep: [0.05, 0.05, 0.14, 0.98], glow: [0.26, 0.20, 0.42, 0.98], fog: [0.24, 0.22, 0.46] }, // 8 CARNIVAL_PIER
];

// Generated from Shaders3D.kt by scripts/sync_course_shaders.py

export const UPGRADED_SKY_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uBackdropTex;
uniform vec3 uSkyTint;
uniform float uWinterMode;
uniform int uBiomeId;
uniform float uTime;
uniform float uScroll;
uniform vec3 uFogColor;
uniform float uFogMix;
out vec4 fragColor;

float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
}

float skyNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
        mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
        mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
        u.y
    );
}

float skyFbm(vec2 p) {
    float v = skyNoise(p) * 0.56;
    v += skyNoise(p * 2.08 + vec2(4.7, 1.9)) * 0.29;
    v += skyNoise(p * 4.21 + vec2(9.2, 5.4)) * 0.15;
    return v;
}

// Volumetric sunlit 3D cumulus cloud bank: sun-kissed bright tops and soft shaded undersides.
vec3 applyCumulusBank(
    vec3 sky,
    vec2 uv,
    float yBandTop,
    float yBandBot,
    float drift,
    vec2 sunPos,
    vec3 litCol,
    vec3 shadowCol,
    float strength
) {
    // Keep a clear opening around the key light. Two scales of scallops and
    // a thin sunlit edge give the banks a silhouette even at racing resolution.
    float level = (uv.y - yBandTop) / (yBandBot - yBandTop);
    if (level < 0.0 || level > 1.0) return sky;
    float x = uv.x * 3.6 + drift + float(uBiomeId) * 1.37;
    vec2 q = vec2(x, level * 2.2);
    float detail = skyFbm(q * 2.6);
    float opening = 1.0 - smoothstep(0.02, 0.34, abs(uv.x - sunPos.x));
    float scallop = sin(x * 3.1) * 0.15 + sin(x * 7.9 + 1.8) * 0.058;
    float top = 0.34 + 0.32 * opening + scallop + 0.26 * (detail - 0.5);
    float inside = level - top;
    float density = smoothstep(-0.012, 0.024, inside) * (1.0 - smoothstep(0.63, 1.0, level));
    if (density < 0.004) return sky;
    float depth = smoothstep(0.02, 0.29, inside + 0.14 * (0.5 - detail));
    float silver = 1.0 - smoothstep(0.0, 0.065, inside);
    float fold = smoothstep(0.34, 0.73, skyFbm(q * 1.4 + vec2(0.7, 4.8)));
    vec3 cloud = mix(litCol, shadowCol * 0.86, depth * (0.46 + 0.51 * fold));
    cloud += litCol * (0.08 + 0.13 * opening) * silver;
    return mix(sky, cloud, density * strength);
}

float hexRim(vec2 p) {
    p = abs(p);
    float d = max(dot(p, normalize(vec2(1.0, 1.732))), p.x);
    return smoothstep(0.42, 0.48, d) * (1.0 - smoothstep(0.49, 0.52, d));
}

void main() {
    float y = vUv.y;
    float aspect = abs(dFdy(vUv.y)) / max(abs(dFdx(vUv.x)), 1e-6);
    vec2 discScale = vec2(1.0, 1.0 / max(aspect, 0.001));
    vec3 col = vec3(0.18, 0.60, 0.95);

    if (uBiomeId == 0) {
        // Sunlit Maple: deep cerulean zenith to golden-apricot horizon, volumetric clouds, 3 autumn ridges.
        col = mix(vec3(0.085, 0.32, 0.69), vec3(0.54, 0.78, 0.96), smoothstep(0.0, 0.20, y));
        col = mix(col, vec3(1.00, 0.75, 0.46), smoothstep(0.10, 0.27, y));
        vec2 sunPos = vec2(0.74, 0.175);
        vec2 toSun = (vUv - sunPos) * discScale;
        float radius = length(toSun);
        col += vec3(0.65, 0.29, 0.035) * exp(-6.5 * radius);
        col = mix(col, vec3(1.00, 0.98, 0.80), 1.0 - smoothstep(0.060, 0.067, radius));
        col = applyCumulusBank(
            col, vUv, 0.04, 0.36, uTime * 0.012 + uScroll * 0.18, sunPos,
            vec3(1.00, 0.97, 0.88), vec3(0.76, 0.66, 0.72), 0.82
        );
        for (int layer = 0; layer < 3; layer++) {
            float k = float(layer);
            float x = vUv.x * (5.6 + k * 1.1) + k * 9.3 + uScroll * (0.38 + k * 0.26);
            float h = 0.226 + k * 0.049 + 0.026 * sin(x) + 0.019 * cos(x * 2.64)
                    + 0.008 * sin(x * 9.2) + 0.003 * cos(x * 19.2);
            vec3 ridge = mix(vec3(0.69, 0.43, 0.44), vec3(0.13, 0.23, 0.37), k * 0.48);
            vec3 mapleWarm = mix(vec3(0.92, 0.46, 0.20), vec3(0.96, 0.72, 0.34), 0.5 + 0.5 * sin(x * 2.3));
            ridge = mix(ridge, mapleWarm, smoothstep(0.0, 0.04, y - h) * (0.28 + 0.12 * k));
            ridge = mix(ridge, vec3(0.94, 0.80, 0.60), smoothstep(h, h + 0.18, y) * 0.62);
            col = mix(col, ridge, smoothstep(h - 0.0025, h + 0.0025, y));
        }
    } else if (uBiomeId == 1) {
        // Honeycomb Hive: warm sunlit amber cathedral sky, diagonal golden sunbeams, wax arch horizon.
        col = mix(vec3(0.56, 0.205, 0.065), vec3(1.00, 0.80, 0.34), smoothstep(0.0, 0.31, y));
        col = mix(col, vec3(0.90, 0.54, 0.12), smoothstep(0.54, 1.0, y));
        float sunShaft = pow(sin((vUv.x * 1.15 - y * 0.68) * 11.0 + uTime * 0.22) * 0.5 + 0.5, 4.0);
        col += vec3(1.00, 0.96, 0.74) * sunShaft * 0.26 * (1.0 - smoothstep(0.15, 0.85, y));
        vec2 hUv = vec2(vUv.x * 7.5, (y + uScroll * 0.16) * 11.5);
        vec2 r = vec2(1.0, 1.732);
        vec2 h = r * 0.5;
        vec2 a = mod(hUv, r) - h;
        vec2 b = mod(hUv - h, r) - h;
        vec2 gv = (dot(a, a) < dot(b, b)) ? a : b;
        col += vec3(1.00, 0.94, 0.68) * hexRim(gv * 1.02) * 0.28 * (1.0 - smoothstep(0.12, 0.84, y));
        col = applyCumulusBank(
            col, vUv, 0.06, 0.40, uTime * 0.010, vec2(0.24, 0.10),
            vec3(1.00, 0.96, 0.78), vec3(0.86, 0.54, 0.16), 0.55
        );
        float sun = 1.0 - smoothstep(0.0, 0.82, length(vUv - vec2(0.22, 0.10)));
        col += vec3(1.00, 0.98, 0.86) * sun * 0.34;
        vec2 moteCell = floor(vec2(vUv.x * 14.0, (y + uTime * 0.03) * 18.0));
        vec2 moteLocal = fract(vec2(vUv.x * 14.0, (y + uTime * 0.03) * 18.0)) - 0.5;
        if (hash21(moteCell) > 0.74) {
            float m = 1.0 - smoothstep(0.02, 0.18, length(moteLocal));
            col += vec3(1.0, 0.98, 0.78) * m * 0.48;
        }
    } else if (uBiomeId == 2) {
        // Glacier Slide: crisp royal-cobalt alpine sky, puffy sunlit snow-clouds, subtle aurora, 3 snow peaks.
        col = mix(vec3(0.06, 0.28, 0.72), vec3(0.24, 0.64, 0.96), smoothstep(0.0, 0.48, y));
        col = mix(col, vec3(0.76, 0.95, 1.00), smoothstep(0.46, 0.96, y));
        float aurWave = sin(vUv.x * 8.5 + uTime * 0.55) * 0.045 + sin(vUv.x * 15.0 - uTime * 0.35) * 0.02;
        float aurBand = 1.0 - smoothstep(0.0, 0.20, abs(y - (0.16 + aurWave)));
        float aurCurtain = 0.5 + 0.5 * sin(vUv.x * 26.0 + uTime * 0.9);
        vec3 aurCol = mix(vec3(0.16, 0.96, 0.76), vec3(0.24, 0.74, 1.00), smoothstep(0.15, 0.85, vUv.x));
        col += aurCol * aurBand * (0.22 + 0.24 * aurCurtain);
        col = applyCumulusBank(
            col, vUv, 0.04, 0.34, uTime * 0.011 + uScroll * 0.15, vec2(0.72, 0.12),
            vec3(0.99, 0.99, 1.00), vec3(0.64, 0.78, 0.94), 0.78
        );
        for (int layer = 0; layer < 3; layer++) {
            float k = float(layer);
            float x = vUv.x * (2.1 + 0.72 * k) + 0.28 + k * 3.1 + uScroll * (0.025 + 0.020 * k);
            float slope = fract(x) - 0.5;
            float tooth = abs(slope);
            float ridge = 0.162 + k * 0.059 + tooth * 0.21 + sin(x * 12.0) * 0.026
                        + cos(x * 25.0) * 0.011 + sin(x * 57.0) * 0.004;
            ridge += 0.012 * (skyNoise(vec2(x * 34.0, k)) - 0.5);
            float below = y - ridge;
            float fold = smoothstep(-0.015, 0.015, slope - below * 0.48 + sin(x * 27.0) * 0.025);
            float cap = 1.0 - smoothstep(0.028, 0.042, below + sin(44.0 * x) * 0.013 + tooth * 0.049);
            vec3 rock = mix(vec3(0.16, 0.30, 0.56), vec3(0.36, 0.58, 0.80), fold);
            vec3 snow = mix(vec3(0.48, 0.70, 0.96), vec3(1.00, 0.98, 0.91), fold);
            vec3 peak = mix(rock, snow, cap);
            peak = mix(peak, vec3(0.64, 0.84, 0.96), smoothstep(0.02, 0.24, below) * 0.65);
            col = mix(col, peak, smoothstep(-0.002, 0.002, below) * (0.78 + 0.10 * k));
        }
    } else if (uBiomeId == 3) {
        // Waterfall Canyon: tropical cerulean sky, lush cumulus clouds, rainbow arc, multi-cascade jungle cliffs.
        col = mix(vec3(0.08, 0.52, 0.90), vec3(0.42, 0.86, 0.98), smoothstep(0.0, 0.52, y));
        col = mix(col, vec3(0.78, 0.98, 0.98), smoothstep(0.52, 1.0, y));
        col = applyCumulusBank(
            col, vUv, 0.02, 0.32, uTime * 0.014 + uScroll * 0.14, vec2(0.52, 0.08),
            vec3(1.00, 0.99, 0.96), vec3(0.62, 0.82, 0.92), 0.85
        );
        float rbDist = length((vUv - vec2(0.5, 0.46)) * vec2(1.0, 1.35));
        float rbBand = smoothstep(0.36, 0.41, rbDist) * (1.0 - smoothstep(0.46, 0.51, rbDist));
        vec3 rbCol = 0.5 + 0.5 * cos(6.283 * ((rbDist - 0.36) * 7.0 + vec3(0.0, 0.33, 0.67)));
        col += rbCol * rbBand * 0.30 * (1.0 - smoothstep(0.58, 0.88, y));
        float cliffTop = 0.246 - abs(vUv.x - 0.5) * 0.19 + sin(vUv.x * 16.0 + uScroll * 0.4) * 0.026
                       + 0.041 * (skyFbm(vec2(vUv.x * 22.0, 9.0)) - 0.5);
        if (y > cliffTop) {
            float mossLip = 1.0 - smoothstep(0.0, 0.045, y - cliffTop);
            vec3 cliff = mix(vec3(0.42, 0.34, 0.24), vec3(0.26, 0.50, 0.34), 0.5 + 0.5 * sin(vUv.x * 22.0 + y * 14.0));
            cliff = mix(cliff, vec3(0.20, 0.62, 0.28), mossLip * 0.85);
            float wf1 = 1.0 - smoothstep(0.008, 0.038, abs(vUv.x - 0.22));
            float wf2 = 1.0 - smoothstep(0.008, 0.032, abs(vUv.x - 0.78));
            float wf3 = 1.0 - smoothstep(0.006, 0.022, abs(vUv.x - 0.62));
            float fallMask = max(max(wf1, wf2), wf3);
            float fallFoam = 0.72 + 0.28 * sin(y * 54.0 - uTime * 11.5);
            cliff = mix(cliff, vec3(0.90, 0.99, 1.00) * fallFoam, fallMask * 0.95);
            col = mix(col, cliff, smoothstep(cliffTop - 0.004, cliffTop + 0.004, y) * 0.92);
        }
        col = mix(col, vec3(0.84, 0.99, 1.00), smoothstep(0.64, 1.0, y) * 0.38);
    } else if (uBiomeId == 4) {
        // Volcano Gauntlet: obsidian-crimson sky, fire-underlit ash cumulus clouds, twin erupting calderas.
        col = mix(vec3(0.09, 0.03, 0.06), vec3(0.82, 0.23, 0.085), smoothstep(0.0, 0.32, y));
        col = mix(col, vec3(0.98, 0.44, 0.10), smoothstep(0.42, 0.96, y));
        col = applyCumulusBank(
            col, vUv, 0.05, 0.38, uTime * 0.015, vec2(0.50, 0.85),
            vec3(0.96, 0.46, 0.14), vec3(0.18, 0.08, 0.10), 0.78
        );
        // A second ridge behind the crater keeps the valleys open to the sunset.
        float vx = vUv.x + uScroll * 0.026;
        float farLip = 0.204 + 0.034 * sin(vx * 19.0) - 0.055 * skyFbm(vec2(vx * 12.0, 4.7));
        col = mix(col, vec3(0.38, 0.13, 0.19), 0.67 * smoothstep(-0.003, 0.003, y - farLip));
        float x = fract(2.0 * vx + 0.56) - 0.5;
        float slope = max(0.0, abs(x) - 0.072);
        float top = 0.153 + 0.018 * sin(8.0 * vx) + slope * (0.46 - 0.25 * slope);
        top += 0.025 * (skyFbm(vec2(vx * 46.0, 3.1)) - 0.5);
        float z = y - top;
        float vent = 1.0 - smoothstep(0.034, 0.15, abs(x));
        col += vec3(1.0, 0.38, 0.04) * vent * exp(-33.0 * abs(z));
        if (z > -0.004) {
            float fold = x + sin(y * 93.0 + 3.0 * sin(y * 39.0)) * 0.007;
            float rib = fold / (0.14 + 2.9 * z);
            float lava = min(abs(rib + 0.21), abs(rib - 0.31));
            float rim = (1.0 - smoothstep(0.004, 0.011, z)) * vent;
            float stream = (1.0 - smoothstep(0.010, 0.039, lava)) * (1.0 - smoothstep(0.025, 0.14, z));
            vec3 rock = mix(vec3(0.105, 0.055, 0.10), vec3(0.40, 0.12, 0.11),
                            0.28 + 0.19 * sin(rib * 15.0) + 0.28 * exp(-19.0 * abs(z)));
            rock += vec3(0.70, 0.12, 0.01) * exp(-14.0 * lava - 8.0 * abs(z));
            vec3 melt = mix(rock, vec3(1.35, 0.54, 0.08), max(rim, stream));
            col = mix(col, melt, smoothstep(-0.002, 0.002, z));
        }
        vec2 embUv = vec2(vUv.x * 16.0 + sin(y * 6.0 + uTime) * 0.35, (y + uTime * 0.09) * 20.0);
        vec2 embCell = floor(embUv);
        vec2 embLoc = fract(embUv) - 0.5;
        if (hash21(embCell) > 0.74) {
            float spark = 1.0 - smoothstep(0.012, 0.12, length(embLoc * vec2(1.0, 1.35)));
            col += vec3(1.0, 0.70, 0.18) * spark * 0.85;
        }
    } else if (uBiomeId == 5) {
        // Christmas Workshop: royal sapphire winter night, twinkling stars, festive aurora, lit alpine village.
        col = mix(vec3(0.04, 0.11, 0.30), vec3(0.14, 0.36, 0.68), smoothstep(0.0, 0.54, y));
        col = mix(col, vec3(0.46, 0.74, 0.96), smoothstep(0.54, 1.0, y));
        vec2 stCell = floor(vUv * vec2(28.0, 38.0));
        vec2 stLoc = fract(vUv * vec2(28.0, 38.0)) - 0.5;
        float stRnd = hash21(stCell);
        if (stRnd > 0.76 && y < 0.52) {
            float tw = 0.55 + 0.45 * sin(uTime * 3.8 + stRnd * 30.0);
            col += vec3(1.0, 0.97, 0.82) * smoothstep(0.15, 0.01, length(stLoc)) * tw * 0.92;
        }
        float xAur = smoothstep(0.20, 0.0, abs(y - (0.19 + sin(vUv.x * 7.0 + uTime * 0.5) * 0.04)));
        vec3 xAurCol = mix(vec3(0.16, 0.94, 0.60), vec3(0.98, 0.38, 0.60), sin(vUv.x * 5.0) * 0.5 + 0.5);
        float curtain = 0.5 + 0.5 * sin(41.0 * vUv.x + uTime * 0.52 + 2.5 * sin(17.0 * vUv.x));
        col += xAurCol * xAur * (0.14 + 0.20 * xAur + 0.10 * curtain);
        float sx = vUv.x + 0.04 * uScroll;
        float snowHill = 0.221 + 0.033 * cos(sx * 10.6) - 0.029 * skyFbm(vec2(sx * 9.1, 4.3));
        float depth = y - snowHill;
        vec3 hill = mix(vec3(0.78, 0.89, 1.0), vec3(0.16, 0.26, 0.52), smoothstep(0.0, 0.12, depth));
        col = mix(col, hill, 0.86 * smoothstep(-0.002, 0.002, depth));
        // Stagger the tree line against moonlit snow, fading into the bank.
        float fir = sx * 21.0;
        float seed = hash21(vec2(floor(fir), 5.6));
        float height = 0.024 + 0.036 * seed;
        float h = 1.0 + (depth - 0.019 - 0.013 * sin(floor(fir) * 4.0)) / height;
        float edge = 0.36 * h + 0.11 * fract(3.0 * h) - abs(fract(fir) - 0.5);
        float trees = smoothstep(-0.05, 0.04, edge) * smoothstep(0.0, 0.12, h);
        vec3 spruce = mix(vec3(0.075, 0.18, 0.32), vec3(0.42, 0.66, 0.88),
                          (0.6 + 0.4 * seed) * (1.0 - smoothstep(0.45, 1.0, fract(3.0 * h))));
        col = mix(col, spruce, trees * (1.0 - smoothstep(0.66, 1.04, h)) * 0.83);
    } else if (uBiomeId == 6) {
        // Ocean Reef: vivid cerulean tropical sky, puffy sunlit cumulus clouds, distant tropical islands & sea sparkle.
        col = mix(vec3(0.05, 0.44, 0.86), vec3(0.24, 0.78, 0.98), smoothstep(0.0, 0.46, y));
        col = mix(col, vec3(0.56, 0.94, 0.98), smoothstep(0.46, 0.88, y));
        vec2 sunPos = vec2(0.69, 0.148);
        float sunD = length((vUv - sunPos) * discScale);
        float sunOrb = 1.0 - smoothstep(0.0, 0.44, sunD);
        col = mix(col, vec3(1.0, 0.97, 0.81), 1.0 - smoothstep(0.044, 0.051, sunD));
        col += vec3(1.00, 0.98, 0.84) * sunOrb * 0.36;
        col = applyCumulusBank(
            col, vUv, 0.04, 0.38, uTime * 0.015 + uScroll * 0.14, sunPos,
            vec3(1.00, 0.99, 0.95), vec3(0.62, 0.80, 0.94), 0.90
        );
        // Distant sunlit tropical ocean horizon & layered volcanic/palm island silhouettes
        float horizonY = 0.257 + uScroll * 0.014;
        if (y < horizonY + 0.02) {
            for (int layer = 0; layer < 2; layer++) {
                float k = float(layer);
                float x = vUv.x + uScroll * (0.025 + 0.030 * k) + 0.19 * k;
                float hills = 0.52 + 0.30 * sin(12.0 * x + 0.4) + 0.18 * sin(40.0 * x);
                float height = (0.083 - 0.018 * k) * hills + 0.043 * (skyFbm(vec2(x * 23.0, k)) - 0.5);
                float depth = y - horizonY + height;
                float foliage = 0.5 + 0.5 * sin(44.0 * x + 7.0 * y);
                vec3 land = mix(vec3(0.04, 0.40, 0.48), vec3(0.41, 0.75, 0.30),
                                0.08 + 0.20 * foliage + 0.43 * exp(-60.0 * abs(depth)));
                float beach = smoothstep(-0.006, -0.001, y - horizonY);
                land = mix(land, vec3(0.98, 0.92, 0.66), beach * 0.88);
                col = mix(col, land, smoothstep(-0.002, 0.002, depth) * (0.58 + 0.36 * k));
            }
        }
        if (y > horizonY) {
            float seaT = smoothstep(horizonY, 1.0, y);
            vec3 seaBand = mix(vec3(0.08, 0.72, 0.88), vec3(0.04, 0.40, 0.70), seaT);
            float glint = smoothstep(0.12, 0.0, abs(vUv.x - sunPos.x + sin(y * 70.0 + uTime * 1.5) * 0.012));
            float spark = 0.5 + 0.5 * sin(y * 160.0 - uTime * 3.0 + vUv.x * 18.0);
            seaBand += vec3(1.00, 0.98, 0.86) * glint * spark * (1.0 - seaT * 0.6) * 0.52;
            col = mix(col, seaBand, smoothstep(horizonY, horizonY + 0.02, y));
        }
    } else if (uBiomeId == 8) {
        // Carnival Pier: royal sapphire twilight over golden sunset horizon, stars, full moon & boardwalk silhouettes.
        col = mix(vec3(0.03, 0.09, 0.24), vec3(0.09, 0.24, 0.48), smoothstep(0.0, 0.46, y));
        col = mix(col, vec3(0.89, 0.39, 0.25), smoothstep(0.155, 0.305, y));
        col = mix(col, vec3(0.09, 0.24, 0.46), smoothstep(0.65, 1.0, y));
        vec2 stCell = floor(vUv * vec2(34.0, 44.0));
        vec2 stLoc = fract(vUv * vec2(34.0, 44.0)) - 0.5;
        float stRnd = hash21(stCell);
        if (stRnd > 0.78 && y < 0.46) {
            float tw = 0.55 + 0.45 * sin(uTime * 3.2 + stRnd * 40.0);
            col += vec3(0.94, 0.94, 1.0) * smoothstep(0.14, 0.01, length(stLoc)) * tw * 0.86;
        }
        vec2 moonC = vec2(0.80, 0.17);
        vec2 moonP = (vUv - moonC) * discScale;
        float moonD = length(moonP);
        col += vec3(1.00, 0.90, 0.68) * smoothstep(0.32, 0.0, moonD) * 0.34;
        float moonDisc = smoothstep(0.070, 0.064, moonD);
        float crater = smoothstep(0.022, 0.0, length(moonP - vec2(-0.018, -0.012))) * 0.08
            + smoothstep(0.014, 0.0, length(moonP - vec2(0.022, 0.018))) * 0.07
            + smoothstep(0.010, 0.0, length(moonP - vec2(0.010, -0.034))) * 0.06;
        vec3 moonCol = mix(vec3(1.00, 0.97, 0.88), vec3(0.90, 0.88, 0.82), smoothstep(0.0, 0.07, moonP.x + moonP.y));
        col = mix(col, moonCol - crater, moonDisc);
        float horizon = 0.275 + uScroll * 0.012;
        if (y > horizon) {
            float sea = smoothstep(horizon, 1.0, y);
            vec3 seaCol = mix(vec3(0.06, 0.18, 0.38), vec3(0.03, 0.09, 0.22), sea);
            float path = smoothstep(0.07, 0.0, abs(vUv.x - moonC.x + sin(y * 60.0 + uTime * 1.6) * 0.008));
            float ripple = 0.5 + 0.5 * sin(y * 140.0 - uTime * 2.2 + vUv.x * 9.0);
            seaCol += vec3(1.0, 0.92, 0.78) * path * ripple * (1.0 - sea) * 0.60;
            col = seaCol;
        }
        float ground = horizon - 0.012;
        float tents = ground - max(0.0, 0.05 - abs(fract(vUv.x * 3.2 + 0.1) - 0.5) * 0.24);
        vec2 fw = (vUv - vec2(0.24, ground - 0.085 * aspect)) * discScale;
        float fwR = length(fw);
        float wheel = smoothstep(0.012, 0.004, abs(fwR - 0.085));
        float spokeA = atan(fw.y, fw.x) + uTime * 0.12;
        float spokes = smoothstep(0.10, 0.0, abs(sin(spokeA * 6.0))) * step(fwR, 0.085);
        vec3 sil = vec3(0.03, 0.08, 0.18);
        if (y > tents && y < horizon && vUv.x > 0.40) col = sil;
        col = mix(col, sil, max(wheel, spokes * 0.85) * step(y, horizon));
        float bulbA = floor((atan(fw.y, fw.x) + uTime * 0.12) * 4.0);
        float onWheel = smoothstep(0.010, 0.002, abs(fwR - 0.085)) * step(0.6, fract((atan(fw.y, fw.x) + uTime * 0.12) * 4.0));
        vec3 bulbCol = mix(vec3(1.0, 0.42, 0.66), vec3(0.42, 0.92, 1.0), step(0.5, fract(bulbA * 0.5)));
        col += bulbCol * onWheel * 0.90 * step(y, horizon);
        float garland = smoothstep(0.006, 0.0, abs(y - (tents - 0.004))) * step(0.40, vUv.x)
            * step(0.5, fract(vUv.x * 60.0 + uTime * 0.8));
        col += vec3(1.0, 0.84, 0.46) * garland * 0.95;
        float cyc = floor(uTime / 2.7);
        vec2 fc = vec2(0.15 + 0.7 * hash21(vec2(cyc, 3.1)), 0.20 + 0.16 * hash21(vec2(cyc, 7.7)));
        float age = fract(uTime / 2.7);
        float ring = abs(length((vUv - fc) * discScale) - age * 0.11);
        float sparks = step(0.55, fract(atan(vUv.y - fc.y, vUv.x - fc.x) * 2.6));
        vec3 fwCol = 0.55 + 0.45 * cos(6.283 * (hash21(vec2(cyc, 1.3)) + vec3(0.0, 0.33, 0.67)));
        col += fwCol * smoothstep(0.010, 0.0, ring) * sparks * (1.0 - age) * 0.92;
    } else {
        // Forest Canopy: sunlit cerulean sky break, puffy clouds, golden sunbeams & layered emerald treetops.
        col = mix(vec3(0.12, 0.52, 0.66), vec3(0.42, 0.82, 0.66), smoothstep(0.0, 0.48, y));
        col = mix(col, vec3(0.84, 0.96, 0.72), smoothstep(0.48, 1.0, y));
        col = applyCumulusBank(
            col, vUv, 0.03, 0.32, uTime * 0.012 + uScroll * 0.12, vec2(0.24, 0.10),
            vec3(1.00, 0.99, 0.92), vec3(0.64, 0.82, 0.76), 0.82
        );
        float godRay = smoothstep(0.82, 0.0, length(vUv - vec2(0.24, 0.10)));
        col += vec3(1.00, 0.95, 0.72) * godRay * 0.32;
        float shaft = pow(sin((vUv.x * 0.85 + y * 0.55) * 12.0 + uTime * 0.3) * 0.5 + 0.5, 3.0);
        col += vec3(0.98, 0.94, 0.64) * shaft * 0.18 * (1.0 - smoothstep(0.24, 0.82, y));
        for (int layer = 0; layer < 2; layer++) {
            float k = float(layer);
            float cx = vUv.x * (3.2 + k * 1.4) + k * 2.1 + uScroll * (0.12 + k * 0.08);
            float canopy = 0.236 + k * 0.062 + 0.028 * sin(cx * 4.0)
                         - 0.046 * abs(cos(cx * 3.6)) - 0.012 * sin(cx * 22.6);
            canopy -= 0.038 * skyFbm(vec2(cx * 17.0, k));
            vec3 treeCol = mix(vec3(0.10, 0.40, 0.24), vec3(0.18, 0.56, 0.26), k * 0.65);
            float light = exp(-41.0 * abs(y - canopy)) * (0.6 + 0.4 * sin(cx * 21.0));
            treeCol += vec3(0.31, 0.23, 0.06) * light;
            col = mix(col, treeCol, smoothstep(canopy - 0.004, canopy + 0.004, y) * (0.76 + 0.16 * k));
        }
        vec2 ffCell = floor(vec2(vUv.x * 15.0 + sin(uTime * 0.4) * 0.3, (y - uTime * 0.025) * 19.0));
        vec2 ffLoc = fract(vec2(vUv.x * 15.0 + sin(uTime * 0.4) * 0.3, (y - uTime * 0.025) * 19.0)) - 0.5;
        float ffRnd = hash21(ffCell);
        if (ffRnd > 0.76) {
            float tw = 0.55 + 0.45 * sin(uTime * 4.2 + ffRnd * 24.0);
            col += vec3(1.00, 0.88, 0.36) * smoothstep(0.16, 0.02, length(ffLoc)) * tw * 0.62;
        }
    }

    // Soft horizon atmosphere blend — keeps upper sky, clouds & distant peaks crisp while tying into the sea.
    col = mix(col, uFogColor, smoothstep(0.36, 0.82, y) * uFogMix);
    fragColor = vec4(col, 1.0);
}`;

const MARBLE_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform samplerCube uEnvCube;
uniform float uAngleRad;
uniform float uRollAngle;
uniform float uHighlightAlpha;
uniform vec3 uHaloColor;
uniform float uDizzyAmount;
uniform int uFinishStyle;
uniform float uTime;
uniform float uBodyAlpha;
out vec4 fragColor;

// Integrate the rotated pixel footprint before sharpening. A single sample
// with a negative LOD bias makes thin whiskers blink as the pack moves.
vec4 sampleMarble(vec2 uv, vec2 dx, vec2 dy, float pixelSpan) {
    vec2 size = vec2(textureSize(uTex, 0));
    float footprint = max(length(dx * size), length(dy * size));
    float lod = log2(max(footprint, 1.0));
    float detail = smoothstep(1.0, 2.0, footprint) * (1.0 - smoothstep(0.10, 0.18, pixelSpan));
    if (detail <= 0.0) return textureLod(uTex, uv, lod);

    // Four slightly inset quarter-pixel taps leave room for the
    // bilinear footprint of each lookup on the finer mip.
    vec2 a = 0.235 * (dx + dy);
    vec2 b = 0.235 * (dx - dy);
    float fine = max(lod - 1.30, 0.0);
    vec4 sprite = 0.25 * (textureLod(uTex, uv + a, fine) + textureLod(uTex, uv - a, fine)
                        + textureLod(uTex, uv + b, fine) + textureLod(uTex, uv - b, fine));
    vec4 base = textureLod(uTex, uv, lod);
    // Compare only covered pixels, so an ear against clear sky can't
    // acquire a bright outline. Limit the correction on dark markings.
    vec3 high = sprite.rgb * base.a - base.rgb * sprite.a;
    sprite.rgb += clamp(0.28 * high, -0.075, 0.075) * sprite.a;
    return mix(base, sprite, detail);
}

// The sprite is studio-lit already. Keep the face in the original pigment and
// reserve the outer curve for the equipped material, as in the shop preview.
vec3 finishGlaze(vec3 pigment, vec2 sp, vec3 normal, vec3 reflection,
                 float ndotl, float curve, float roll, float detail) {
    float horizon = normal.y + 0.14 * sin(4.5 * sp.x + roll) - 0.08 * roll;
    float band = 1.0 - smoothstep(0.015, 0.22, abs(horizon));
    float light = 0.68 + 0.32 * ndotl;
    vec3 coat = pigment;
    if (uFinishStyle == 1 || uFinishStyle == 2 || uFinishStyle == 8) {
        // Polished bullion, silver and rose copper share a reflected horizon.
        vec3 deep = vec3(0.63, 0.29, 0.015);
        vec3 bright = vec3(1.0, 0.87, 0.18);
        if (uFinishStyle == 2) {
            deep = vec3(0.18, 0.25, 0.37);
            bright = vec3(0.90, 0.96, 1.0);
        } else if (uFinishStyle == 8) {
            deep = vec3(0.55, 0.15, 0.12);
            bright = vec3(1.0, 0.71, 0.58);
        }
        float sky = smoothstep(-0.08, 0.12, horizon);
        float shine = 0.07 + 0.64 * sky + 0.27 * ndotl + 0.34 * max(-horizon, 0.0);
        vec3 metal = mix(deep, bright, shine) * (0.66 + 0.34 * reflection);
        // The wardrobe's narrow overhead arc, broken at the ears.
        float arc = 1.0 - smoothstep(0.012, 0.08, abs(length(sp) - 0.835));
        arc *= smoothstep(0.26, 0.70, normal.y - 0.18 * roll * normal.x);
        coat = mix(metal, vec3(1.0, 0.98, 0.90), max(0.75 * band, 0.63 * arc));
    } else if (uFinishStyle == 3) {
        // Iridescent pearl
        vec3 pearl = 0.69 + 0.31 * cos(5.0 * normal.z - uTime * 1.6 + vec3(0.0, 2.09, 4.19));
        coat = mix(pigment, pearl, 0.76) * light;
    } else if (uFinishStyle == 4) {
        // Indigo glass with a moving cyan edge
        float cloud = 0.5 + 0.5 * sin(5.0 * sp.y + 2.0 * sp.x - uTime * 1.4);
        coat = mix(vec3(0.26, 0.11, 0.58), vec3(0.19, 0.82, 0.99), cloud);
    } else if (uFinishStyle == 5) {
        coat = mix(pigment, vec3(0.07, 0.89, 0.94), 0.58 + 0.28 * band) * light;
    } else if (uFinishStyle == 6) {
        // Frosted Diamond. Only resolve the triangular cuts on close marbles.
        vec2 cut = mat2(4.0, -2.0, 1.0, 4.0) * sp + normal.z * 2.0;
        vec2 facet = fract(cut);
        float bevel = step(1.0, facet.x + facet.y) - 0.5;
        float ice = 0.24 + 0.46 * ndotl + 0.15 * band + 0.26 * bevel * detail;
        coat = mix(vec3(0.20, 0.56, 0.86), vec3(0.94, 1.0, 1.0), ice);
    } else if (uFinishStyle == 7) {
        coat = mix(vec3(0.57, 0.025, 0.11), vec3(1.0, 0.23, 0.37), 0.74 * ndotl + 0.26 * band);
    } else if (uFinishStyle == 9) {
        coat = mix(vec3(0.03, 0.37, 0.27), vec3(0.27, 0.98, 0.62), 0.67 * ndotl + 0.33 * band);
    } else if (uFinishStyle == 10) {
        // Obsidian has a molten seam under smoked purple glass.
        float seam = sin(7.0 * sp.x + 3.0 * sp.y + 2.4 * sin(5.0 * sp.y + roll));
        float ember = 1.0 - smoothstep(0.0, 0.57, abs(seam + 0.45 * normal.z));
        vec3 lava = mix(vec3(0.56, 0.045, 0.015), vec3(1.0, 0.49, 0.055), ember);
        vec3 rock = vec3(0.105, 0.055, 0.155) + pigment * 0.10 + 0.13 * band;
        coat = mix(rock, lava, ember * (0.78 + 0.22 * sin(3.0 * sp.y + uTime * 2.6)));
    } else if (uFinishStyle == 11) {
        float wave = 0.5 + 0.5 * sin(sp.y * 5.5 - uTime * 2.4 + sp.x * 2.5);
        coat = mix(vec3(0.12, 0.91, 0.61), vec3(0.63, 0.30, 1.0), wave) * light;
    } else if (uFinishStyle >= 12 && uFinishStyle <= 14) {
        // Oscillate through the roll so the inlay stays continuous when the angle wraps.
        float theta = roll * 0.54;
        vec2 q = mat2(cos(theta), sin(theta), -sin(theta), cos(theta)) * sp;
        vec3 brass = vec3(1.0, 0.72, 0.24);
        vec3 enamel;
        if (uFinishStyle == 12) {
            float fold = sin(10.0*q.y + 3.0*q.x + 3.2*cos(4.0*q.x + q.y) + 2.0*normal.z);
            enamel = mix(vec3(1.0, 0.91, 0.73), vec3(1.0, 0.46, 0.61), smoothstep(-0.84, -0.43, fold));
            enamel = mix(enamel, vec3(0.81, 0.06, 0.27), smoothstep(0.20, 0.61, fold));
            enamel = mix(enamel, brass, detail * (1.0 - smoothstep(0.01, 0.16, abs(fold - 0.08))));
        } else if (uFinishStyle == 13) {
            float patchTone = sin(6.0*q.x + q.y*1.5 + sin(8.0*q.y)) + 0.55*cos(10.0*q.y - 3.0*normal.z);
            enamel = mix(vec3(0.09, 0.13, 0.27), vec3(1.0, 0.98, 0.92), smoothstep(-0.87, -0.79, patchTone));
            enamel = mix(enamel, vec3(0.94, 0.25, 0.11), smoothstep(0.24, 0.37, patchTone));
            float scales = 1.0 - abs(sin(13.0*q.x + 4.0*normal.z)) + sin(22.0*q.y + 3.0*q.x);
            enamel = mix(enamel, brass, 0.64 * detail * (1.0 - smoothstep(0.02, 0.19, abs(scales - 0.72))));
        } else {
            float facet = 0.5 + 0.5*sin(9.0*q.y - 4.0*q.x + 4.0*cos(3.0*q.x + normal.z));
            enamel = mix(vec3(0.24, 0.12, 0.55), vec3(0.27, 0.84, 0.92), facet);
            float ring = abs(length(q - vec2(0.1, 0.04)) - 0.68);
            float moon = (1.0 - smoothstep(0.15, 0.19, length(q - vec2(-0.57, 0.49))))
                       * smoothstep(0.14, 0.17, length(q - vec2(-0.51, 0.55)));
            enamel = mix(enamel, brass, max(moon, 1.0 - smoothstep(0.01, 0.048, ring)));
        }
        coat = enamel * light;
    }
    // Curve the reflected sky around the lower edge of the lacquer.
    float horizonLight = smoothstep(0.38, 0.85, -normal.y);
    coat *= 1.0 - 0.23 * horizonLight;
    coat += reflection * (0.055 + 0.07 * horizonLight) * smoothstep(0.73, 0.93, length(sp));
    return mix(pigment, coat, 0.88 * curve);
}

void main() {
    vec2 p = vUv * 2.0 - 1.0;

    float c = cos(-uAngleRad);
    float s = sin(-uAngleRad);
    vec2 rotP = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
    vec2 texUv = rotP * 0.5 + 0.5;
    float pixelSpan = max(length(dFdx(p)), length(dFdy(p))) / 0.84;
    vec4 sprite = sampleMarble(texUv, dFdx(texUv), dFdy(texUv), pixelSpan);
    if (any(greaterThan(abs(rotP), vec2(1.0)))) sprite = vec4(0.0);

    float bodyDist = length(p - vec2(0.0, 0.04));
    float ringAlpha = 0.0;
    if (uHighlightAlpha > 0.05) {
        float outerFade = 1.0 - smoothstep(0.90, 0.98, bodyDist);
        ringAlpha = smoothstep(0.79, 0.85, bodyDist) * outerFade * uHighlightAlpha;
    }

    if (sprite.a < 0.04) {
        if (ringAlpha > 0.02) {
            fragColor = vec4(uHaloColor, ringAlpha * uBodyAlpha);
            return;
        }
        discard;
    }

    // Compensate for transparent black in the mip chain. Bound the
    // recovery because some backends supply straight-alpha edge texels.
    sprite.rgb = clamp(sprite.rgb / mix(0.29, 1.0, sprite.a), 0.0, 1.0);

    // Recover the sphere in view space. The cubemap uses world Z for up.
    vec2 sp = (p - vec2(0.0, 0.04)) / 0.84;
    float clampedSd = min(length(sp), 0.992);
    float nz = sqrt(max(0.0, 1.0 - clampedSd * clampedSd));
    vec3 normal = normalize(vec3(sp.x, -sp.y, nz));
    float ndotl = max(0.0, dot(normal, vec3(-0.36, 0.48, 0.80)));
    float rimFresnel = pow(1.0 - nz, 3.0);

    if (uFinishStyle == 99) {
        float scan = 0.72 + 0.28 * sin(p.y * 34.0 - uTime * 9.0);
        vec3 ghostCol = mix(vec3(0.22, 0.94, 1.00), vec3(1.00, 0.92, 0.42), rimFresnel);
        fragColor = vec4(ghostCol * scan, sprite.a * 0.58 * uBodyAlpha);
        return;
    }
    if (uFinishStyle == 98) {
        float scan = 0.70 + 0.30 * sin(p.y * 30.0 - uTime * 11.0);
        float luma = dot(sprite.rgb, vec3(0.299, 0.587, 0.114));
        vec3 toxicBody = mix(vec3(0.14, 0.76, 0.36), vec3(0.76, 0.28, 1.00), rimFresnel);
        vec3 zombieCol = mix(sprite.rgb * 0.42, toxicBody * (0.65 + 0.65 * luma), 0.72) * scan;
        float outA = max(sprite.a * 0.56 * uBodyAlpha, ringAlpha * uBodyAlpha);
        fragColor = vec4(mix(uHaloColor, zombieCol, sprite.a), outA);
        return;
    }

    vec3 reflected = reflect(vec3(0.0, 0.0, -1.0), normal);
    vec3 envRefl = texture(uEnvCube, vec3(reflected.x, -reflected.z, reflected.y)).rgb;

    // A small contrast curve restores the dark markings lost to minification.
    // Leave the neutral end points in place so white feathers retain their shading.
    float luma = dot(sprite.rgb, vec3(0.299, 0.587, 0.114));
    vec3 ink = clamp(mix(vec3(luma), sprite.rgb, 1.12), 0.0, 1.0);
    ink += 0.48 * ink * (1.0 - ink) * (ink - 0.48);
    float body = 1.0 - smoothstep(0.96, 1.14, length(sp));
    float key = 0.81 + 0.22 * ndotl + 0.075 * normal.y;
    vec3 col = ink * mix(0.98, min(key, 1.0), body);

    // Keep button eyes and the muzzle legible even where they meet the glaze.
    float pigment = smoothstep(0.10, 0.42, luma);
    float curve = smoothstep(0.53, 0.91, clampedSd) * body * (0.10 + 0.90 * pigment);
    float roll = sin(uRollAngle);
    if (uFinishStyle > 0) {
        float detail = 1.0 - smoothstep(0.035, 0.08, pixelSpan);
        col = finishGlaze(col, sp, normal, envRefl, ndotl, curve, roll, detail);
    }

    // Broad satin shoulder and a small, curved studio reflection. Move
    // the light with the roll, keeping it high above the button eyes.
    float lacquer = uFinishStyle > 0 ? curve : 0.0;
    vec2 axis = normalize(vec2(-0.54 + 0.14 * roll, 0.84));
    vec2 keyUv = vec2(dot(normal.xy, axis) - 0.67, dot(normal.xy, vec2(axis.y, -axis.x)));
    keyUv.x += 0.84 * keyUv.y * keyUv.y;
    vec2 gleam = keyUv * vec2(13.0, 4.8);
    float shoulder = exp2(-21.0 * dot(keyUv, keyUv));
    float spec = 0.21 * shoulder + (0.51 + 0.16 * lacquer) * exp2(-dot(gleam, gleam));
    spec *= 1.0 - 0.56 * smoothstep(0.66, 0.95, luma);
    col = mix(col, vec3(1.0, 0.98, 0.90), spec * pigment * body);

    // A curved cool strip from the sky and a low bounce from the deck.
    float side = smoothstep(0.46, 0.86, dot(normal.xy, vec2(0.91, 0.42)));
    float edge = smoothstep(0.66, 0.87, clampedSd) * (1.0 - smoothstep(0.87, 0.97, clampedSd));
    float strip = 1.0 - smoothstep(0.0, 0.085 + pixelSpan, abs(clampedSd - 0.825 - 0.03 * roll));
    float bounce = smoothstep(0.28, 0.85, -normal.y);
    float rim = (0.07 + 0.21 * side + 0.095 * bounce) * edge;
    col = mix(col, envRefl, rim * (0.30 + 0.70 * pigment));
    col = mix(col, vec3(0.85, 0.96, 1.0), strip * side * (0.27 + 0.24 * lacquer) * pigment);

    if (uDizzyAmount > 0.01) {
        col = mix(col, vec3(1.0, 0.94, 0.55), uDizzyAmount * 0.28);
    }

    // Composite only the visible portion of an active halo under the sprite.
    float halo = ringAlpha * (1.0 - sprite.a);
    float coverage = sprite.a + halo;
    fragColor = vec4(mix(col, uHaloColor, halo / coverage), coverage * uBodyAlpha);
}`;

const SPRITE_FRAG = `#version 300 es
precision mediump float;
in vec2 vUv;
in vec3 vNormal;
uniform sampler2D uTex;
uniform float uGlow;
uniform vec3 uGlowColor;
uniform float uAlpha;
// Critter sphere in this layer's UV space (centre u, v; radius) and 0 = plain, 1 = wrap
// shading onto the sphere, 2 = soft contact shadow clipped to the sphere.
uniform vec3 uSphere;
uniform float uShadeMode;
out vec4 fragColor;
void main() {
    vec2 sd = (vUv - uSphere.xy) / max(uSphere.z, 0.001);
    if (uShadeMode > 1.5) {
        if (dot(sd, sd) > 0.985) discard;
        float sa = texture(uTex, vUv, 2.6).a;
        if (sa < 0.02) discard;
        fragColor = vec4(0.09, 0.05, 0.02, sa * 0.34 * uAlpha);
        return;
    }
    vec4 tex = texture(uTex, vUv, uShadeMode > 0.5 ? -0.42 : 0.0);
    if (tex.a < 0.04) discard;
    vec3 n = normalize(vNormal);
    vec3 sunDir = normalize(vec3(-0.36, 0.48, 0.80));
    vec3 halfVec = normalize(sunDir + vec3(0.0, 0.0, 1.0));
    float ndotl = clamp(dot(n, sunDir), 0.0, 1.0);
    float ndoth = clamp(dot(n, halfVec), 0.0, 1.0);
    // 3D Spherical normal diffuse + Blinn-Phong metallic/glossy specular + horizon limb wrap!
    float limbWrap = 0.86 + 0.14 * smoothstep(0.20, 0.88, n.z);
    float spec = pow(ndoth, 34.0) * 0.22 * smoothstep(0.25, 0.95, tex.a);
    vec3 col;
    if (uShadeMode > 0.5) {
        // Front wearables already contain reflections. A uniform white highlight
        // across a whole pair of sunglasses turns the dark lenses grey.
        float sheen = smoothstep(0.12, 0.58, max(tex.r, max(tex.g, tex.b)));
        col = tex.rgb * limbWrap * (0.92 + 0.11 * ndotl);
        col = mix(col, vec3(1.0, 0.95, 0.82), spec * sheen);
        col = mix(col, uGlowColor, 0.26 * uGlow * sheen);
        float wrapDark = 0.30 * smoothstep(0.42, 1.0, abs(sd.x)) + 0.30 * smoothstep(0.15, 1.0, sd.y);
        col *= 1.0 - clamp(wrapDark, 0.0, 0.45);
    } else {
        col = tex.rgb * limbWrap * (0.90 + 0.18 * ndotl)
            + vec3(1.0, 0.99, 0.96) * spec
            + uGlowColor * uGlow * 0.35;
    }
    fragColor = vec4(col, tex.a * uAlpha);
}`;

const MESH_VERT = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
// GroundQuadBatch supplies the fade in Z. Standard two-component
// mesh attributes default the third component to zero.
layout(location = 2) in vec3 aUv;
uniform mat4 uMvp;
uniform mat4 uModel;
uniform mat4 uLightSpaceMatrix;
out vec3 vNormal;
out vec3 vWorldPos;
out vec2 vUv;
out vec4 vLightSpacePos;
flat out float vShadowFade;
void main() {
    vec4 world = uModel * vec4(aPos, 1.0);
    vWorldPos = world.xyz;
    // Cofactors give the inverse transpose up to scale. This also handles
    // the shear of a banked wall and the flat axis of a projected decal.
    mat3 m = mat3(uModel);
    mat3 cof = mat3(cross(m[1], m[2]), cross(m[2], m[0]), cross(m[0], m[1]));
    vec3 normal = cof * aNormal;
    vNormal = normalize(dot(m[0], cof[0]) < 0.0 ? -normal : normal);
    vUv = aUv.xy;
    vShadowFade = aUv.z;
    vLightSpacePos = uLightSpaceMatrix * world;
    gl_Position = uMvp * vec4(aPos, 1.0);
}`;

const SURFACE_LIGHT = `float sampleSunShadow(vec4 lightPos, vec3 n, vec3 sunDir) {
    if (uShadowStrength < 0.05) return 1.0;
    vec3 proj = lightPos.xyz / max(lightPos.w, 0.0001);
    proj = proj * 0.5 + 0.5;
    if (proj.x < 0.004 || proj.x > 0.996 || proj.y < 0.004 || proj.y > 0.996 || proj.z > 0.999) {
        return 1.0;
    }
    float bias = max(0.0022 * (1.0 - dot(n, sunDir)), 0.0009);
    float zRef = proj.z - bias;
    float ofs = 0.72 / float(textureSize(uShadowMap, 0).x);
    // 2 hardware bilinear sampler2DShadow fetches = 8-sample soft PCF in dedicated texture hardware!
    float lit = 0.5 * (
        texture(uShadowMap, vec3(proj.xy + vec2(-ofs, -ofs), zRef)) +
        texture(uShadowMap, vec3(proj.xy + vec2(ofs, ofs), zRef))
    );
    return mix(1.0, mix(0.40, 1.0, lit), uShadowStrength);
}

float seaHash(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
}

float seaNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(seaHash(i), seaHash(i + vec2(1.0, 0.0)), u.x),
               mix(seaHash(i + vec2(0.0, 1.0)), seaHash(i + vec2(1.0, 1.0)), u.x), u.y);
}

float seaFbm(vec2 p) {
    return seaNoise(p) * 0.64 + seaNoise(p * 2.07 + vec2(5.2, 1.3)) * 0.36;
}


// Spline UVs are continuous through turns. U is the full width of the deck,
// V is distance in metres * 0.12. Keep the racing line free of ornament.
vec3 finishShoulder(vec3 bed, float edge, float sun, float shadow) {
    float aa = clamp(fwidth(edge) * 0.65, 0.002, 0.06);
    float run = vUv.y * 2.4;
    float blur = clamp(fwidth(run) * 0.60, 0.008, 0.24);
    float shade = smoothstep(0.60, 1.0, edge);
    bed *= mix(vec3(1.0), vec3(0.71, 0.79, 0.91), shade);

    if (edge < 0.74) return bed;
    // Enamel inset, with a recessed hairline, gilded bevel and a themed centre.
    vec2 p = vec2((edge - 0.916) * 6.0, fract(run) - 0.5);
    vec2 q = abs(p);
    float feather = max(aa * 6.0, blur);
    vec3 enamel;
    vec3 metal = vec3(1.0, 0.73, 0.26);
    float mark;
    if (uBiomeId == 0) {
        // Lozenge marquetry in red-stained walnut.
        enamel = bed * vec3(0.50, 0.23, 0.17);
        mark = q.x + 0.84 * q.y - 0.195;
    } else if (uBiomeId == 1) {
        // Amber cell with an inset dark centre.
        enamel = bed * vec3(0.48, 0.24, 0.14);
        float hex = max(q.x, q.x * 0.5 + q.y * 0.866);
        mark = abs(hex - 0.153) - 0.050;
        metal = vec3(1.0, 0.78, 0.35);
    } else if (uBiomeId == 2 || uBiomeId == 5) {
        // Four-point ice stars in blue glass or evergreen ribbon.
        enamel = (uBiomeId == 2) ? bed * vec3(0.18, 0.42, 0.75) : bed * vec3(0.07, 0.38, 0.39);
        metal = (uBiomeId == 2) ? vec3(0.70, 0.98, 1.0) : vec3(1.0, 0.83, 0.48);
        mark = (q.x + q.y) * 0.72 + 3.5 * q.x * q.y - 0.170;
    } else if (uBiomeId == 3 || uBiomeId == 6) {
        // Sea-glass wave with a pearl in each trough.
        enamel = bed * (uBiomeId == 3 ? vec3(0.08, 0.44, 0.48) : vec3(0.09, 0.34, 0.56));
        metal = vec3(0.92, 0.98, 0.82);
        mark = min(abs(p.x + 0.12 * cos(6.2831853 * p.y)) - 0.038,
                   length(p - vec2(0.098, 0.0)) - 0.075);
    } else if (uBiomeId == 4) {
        // A line of copper chevrons set in cooled basalt.
        enamel = vec3(0.062, 0.038, 0.070) + bed * 0.24;
        metal = vec3(1.0, 0.49, 0.105);
        mark = max(abs(p.y + q.x * 0.74) - 0.079, q.x - 0.192);
    } else if (uBiomeId == 7) {
        // Paired inlaid leaves.
        enamel = bed * vec3(0.14, 0.57, 0.37);
        metal = vec3(0.96, 0.85, 0.42);
        float offset = p.x * sign(p.y) - 0.085;
        mark = length(vec2(offset - 0.45 * (q.y - 0.19), (q.y - 0.19) * 0.55)) - 0.096;
    } else {
        // Brass-rimmed lights in the pier's midnight-blue fascia.
        enamel = bed * vec3(0.15, 0.25, 0.61);
        mark = length(p) - 0.125;
    }
    float ornament = (1.0 - smoothstep(-feather, feather, mark))
                   * (1.0 - smoothstep(0.08, 0.23, feather));
    float bevel = 1.0 - smoothstep(0.009 - aa, 0.009 + aa, abs(edge - 0.842));
    float flute = 1.0 - smoothstep(0.005 - aa, 0.005 + aa, abs(edge - 0.812));
    float seam = 1.0 - smoothstep(0.012 - aa, 0.025 + aa, abs(edge - 0.835));
    vec3 base = mix(bed * (1.0 - 0.44 * seam), enamel, smoothstep(0.84 - aa, 0.84 + aa, edge));
    float sheen = 0.62 + 0.41 * sun * shadow + 0.12 * cos(run * 1.8);
    vec3 trim = metal * sheen + vec3(0.13, 0.12, 0.10) * smoothstep(0.84, 0.85, edge);
    base = mix(base, trim, max(ornament, max(bevel, flute * 0.74)));
    return base * (1.0 - 0.56 * smoothstep(0.933, 1.0, edge));
}

// A rounded handrail with a dark foot, a reflected strip of sky and crimped
// ferrules. Use the profile coordinate so the join follows the banked rail.
uniform mat4 uModel;
vec3 finishRail(vec3 paint, float sun, float shadow, float gloss) {
    // The continuous rails are baked in world space. Local props such as
    // turned posts and bump gates share their paint, but have polar UVs.
    if (any(notEqual(uModel[3].xyz, vec3(0.0)))) {
        // Brass collars on the tall turned posts, clear of moving gates.
        if (uModel[2].z > 3.0 && (uBiomeId == 6 || uBiomeId == 7 || uBiomeId == 5)) {
            float band = min(abs(vUv.y - 0.27), abs(vUv.y - 0.84));
            float collar = 1.0 - smoothstep(0.010, 0.022, band);
            paint = mix(paint, vec3(1.0, 0.72, 0.26) * (0.64 + 0.49 * sun * shadow), collar);
        }
        return paint;
    }
    float crown = abs(vUv.x - 0.5) * 2.0;
    float repeatV = vUv.y * 1.6;
    float joint = abs(fract(repeatV) - 0.5);
    float aa = clamp(fwidth(repeatV) * 0.52, 0.003, 0.08);
    float seam = 1.0 - smoothstep(0.018 - aa, 0.018 + aa, joint);
    float groove = 1.0 - smoothstep(0.021 - aa, 0.028 + aa, joint);
    float crest = 1.0 - smoothstep(0.025, 0.080, crown);
    float skim = 1.0 - smoothstep(0.0, 0.10, abs(crown - 0.29));
    vec3 trim = (uBiomeId == 2) ? vec3(0.86, 0.98, 1.0) : vec3(1.0, 0.71, 0.24);
    if (uBiomeId != 5 && uBiomeId != 8) {
        paint = mix(paint * (1.0 - 0.40 * groove), trim * (0.61 + 0.52 * sun * shadow), max(crest, seam));
    }
    paint *= mix(vec3(1.0), vec3(0.39, 0.41, 0.51), smoothstep(0.22, 0.96, crown));
    return paint + vec3(1.0, 0.96, 0.85) * (skim * 0.18 + gloss * 0.42) * shadow;
}

flat in float vShadowFade;

void shadeSurface() {
    vec3 n = normalize(vNormal);
    vec3 sunDir = normalize(vec3(-0.34, 0.40, 0.85));
    vec3 camVec = uCameraPos - vWorldPos;
    vec3 viewDir = (dot(camVec, camVec) > 0.001) ? normalize(camVec) : normalize(vec3(0.0, -0.78, 0.62));
    float ndotl = clamp(dot(n, sunDir), 0.0, 1.0);
    vec3 halfVec = normalize(sunDir + viewDir);
    float ndoth = clamp(dot(n, halfVec), 0.0, 1.0);
    float fresnel = pow(1.0 - clamp(dot(n, viewDir), 0.0, 1.0), 3.0);

    // Cool skylight on the unlit side, warm key on the crown.
    vec3 hemiFill = mix(vec3(0.70, 0.73, 0.90), vec3(1.04, 1.01, 0.98),
                        clamp(0.30 + 0.33 * n.z + 0.47 * dot(n, sunDir), 0.0, 1.0));

    // Material 30: One tight contact patch and a broader sun shadow.
    // UV Y grows toward -Y in deck space. The core cancels the offset
    // in resolveContactShadowPlacement at every marble size.
    if (uMaterial == 30) {
        vec2 p = vUv * 2.0 - 1.0;
        float core = 1.0 - smoothstep(0.08, 0.58, length(p + vec2(0.16, 0.18)));
        float penumbra = 1.0 - smoothstep(0.20, 0.85, length(p - vec2(0.10, 0.12)));
        float contact = 1.0 - max(vShadowFade, uPulse);
        float alpha = (1.12 * core * contact + 0.88 * penumbra) * contact * uColor.a;
        fragColor = vec4(uColor.rgb * 0.34, alpha);
        return;
    }

    // Material 4: Soft radial contact AO / glow disc`;

const TRACK = `if (uMaterial == 0) {
    vec2 worldUv = vWorldPos.xy * uTexScale + vec2(0.0, uTime * uFlowSpeed);
    bool timber = uBiomeId == 0 || uBiomeId == 7 || uBiomeId == 8;
    vec2 uv = timber ? vec2(vUv.x * 1.5, vUv.y * 0.67) : worldUv;
    vec3 tex = texture(uTex, uv).rgb;
    if (!timber && uBiomeId != 1) {
        vec2 rotated = mat2(0.80, -0.60, 0.60, 0.80) * (uv * 0.61 + vec2(0.37, 0.73));
        tex = mix(tex, texture(uTex, rotated).rgb, 0.32);
    }
    vec3 skirt = tex * uAccent.rgb * hemiFill * (0.48 + 0.46 * ndotl);

    float edge = abs(vUv.x * 2.0 - 1.0);
    float spec = pow(ndoth, 38.0) * 0.13 * shadow;
    vec3 extraGlow = envRefl * fresnel * 0.09;
    if (uBiomeId == 0) {
        float plank = floor(uv.x * 6.0 + 0.5);
        float tone = 0.94 + 0.055 * cos(plank * 4.22);
        tex = pow(tex, vec3(1.45)) * vec3(0.98, 0.93, 0.91) * tone;
        spec *= 0.62;
    } else if (uBiomeId == 1) {
        // Preserve the hexagons, with a translucent beeswax centre.
        tex *= mix(vec3(1.08, 1.00, 0.87), vec3(0.78, 0.53, 0.39), edge * edge);
        extraGlow += vec3(0.11, 0.065, 0.006) * smoothstep(0.5, 0.9, tex.g);
    } else if (uBiomeId == 2) {
        // Aquamarine depth under polished ice, interrupted by fine trapped frost.
        float frost = smoothstep(0.64, 0.94, tex.r);
        tex = mix(tex * vec3(0.64, 0.86, 1.0), vec3(0.72, 0.96, 1.0), frost * 0.56);
        vec3 ray = reflect(-viewDir, n);
        float sheet = pow(max(0.0, 0.5 + 0.5 * sin(ray.x * 9.0 + ray.y * 5.0)), 6.0);
        extraGlow = envRefl * (0.05 + fresnel * 0.17 + sheet * 0.11) * shadow;
    } else if (uBiomeId == 3) {
        float c1 = sin(vWorldPos.x * 1.9 + uTime * 2.4 + sin(vWorldPos.y * 1.5 - uTime * 1.8));
        float c2 = sin(vWorldPos.y * 2.3 - uTime * 2.9 + cos(vWorldPos.x * 1.7 + uTime * 1.5));
        float caustic = pow(clamp((c1 + c2) * 0.25 + 0.5, 0.0, 1.0), 4.0);
        tex = mix(tex, vec3(0.035, 0.53, 0.56), 0.32);
        extraGlow += vec3(0.54, 0.98, 0.93) * caustic * 0.22;
    } else if (uBiomeId == 4) {
        float vein = pow(max(0.0, tex.r - tex.b * 1.15), 1.4);
        float magmaPulse = 0.72 + 0.28 * sin(uTime * 3.4 + vWorldPos.y * 0.4);
        tex = tex * vec3(0.90, 0.90, 1.12) + vec3(0.06, 0.055, 0.12);
        extraGlow += vec3(1.0, 0.31, 0.035) * vein * magmaPulse * 1.16;
    } else if (uBiomeId == 5) {
        float sugar = pow(max(0.0, sin(vWorldPos.x * 8.0 + 0.7) * cos(vWorldPos.y * 8.0)), 16.0);
        tex *= vec3(0.76, 0.86, 0.98);
        extraGlow += vec3(0.92, 0.97, 1.0) * sugar * 0.15;
    } else if (uBiomeId == 6) {
        float c1 = sin(vWorldPos.x * 2.1 + uTime * 2.2 + sin(vWorldPos.y * 1.6 - uTime * 1.7));
        float c2 = sin(vWorldPos.y * 2.4 - uTime * 2.6 + cos(vWorldPos.x * 1.8 + uTime * 1.4));
        float caustic = pow(clamp((c1 + c2) * 0.25 + 0.5, 0.0, 1.0), 3.6);
        // Suppress high-frequency whitecaps under the racers.
        tex = mix(tex * vec3(0.76, 0.94, 1.0), vec3(0.04, 0.48, 0.61), 0.38);
        spec = pow(ndoth, 40.0) * 0.15 * shadow;
        extraGlow += vec3(0.42, 0.98, 1.0) * caustic * 0.18;
    } else if (uBiomeId == 7) {
        tex *= vec3(1.14, 1.04, 0.85);
    } else if (uBiomeId == 8) {
        // Match the 2.6 m spacing of the lights on the pier.
        float beat = 0.5 + 0.5 * cos(vUv.y * (6.2831853 / (2.6 * 0.12)));
        float pool = (0.19 + 0.81 * beat * beat) * smoothstep(0.28, 0.91, edge);
        tex = pow(tex, vec3(1.68)) * vec3(0.76, 0.63, 0.70);
        extraGlow += vec3(1.0, 0.56, 0.12) * pool * 0.38;
    }

    vec3 shade = mix(vec3(0.39, 0.47, 0.62), vec3(1.05, 1.01, 0.97), ndotl * shadow);
    if (uBiomeId == 0 || uBiomeId == 7) {
        // Broken light on the boards, anchored to the forest as the camera moves.
        vec2 leaf = vWorldPos.xy * 0.33 + vec2(0.06 * sin(uTime * 0.52), 0.0);
        float canopy = smoothstep(0.31, 0.63, seaFbm(leaf) + 0.09 * (1.0 - edge));
        shade *= mix(vec3(0.71, 0.78, 0.88), vec3(1.11, 1.05, 0.94), canopy);
    }
    vec3 lit = tex * uColor.rgb * shade + vec3(1.0, 0.96, 0.84) * spec + extraGlow;
    // Evaluate the UV derivatives before selecting the vertical skirt.
    vec3 deck = finishShoulder(lit, edge, ndotl, shadow);
    fragColor = vec4(n.z <= 0.5 ? skirt : deck, 1.0);
    return;
}

// Material 1: Biome-Matched Sculpted Guardrails + Environment Reflection
if (uMaterial == 1) {
    vec2 railUv = vec2((vWorldPos.x + vWorldPos.y) * uTexScale, vUv.y * 1.6);
    vec3 tex = texture(uTex, railUv).rgb;
    float crest = smoothstep(0.52, 1.0, n.z);
    float satinSpec = pow(ndoth, 30.0) * 0.38 * shadow;
    vec3 lit;
    if (uBiomeId == 0) {
        vec3 lacquer = uColor.rgb * (0.72 + tex.r * 0.35) * (0.79 + crest * 0.34);
        lit = lacquer * hemiFill * (0.56 + 0.55 * ndotl * shadow) + envRefl * fresnel * 0.13;
    } else if (uBiomeId == 2) {
        vec3 ice = mix(uColor.rgb * vec3(0.52, 0.86, 1.05), vec3(0.67, 0.94, 1.0), crest);
        lit = ice * (0.85 + 0.15 * tex.b) * (0.66 + 0.38 * ndotl * shadow)
            + envRefl * (0.055 + fresnel * 0.22);
    } else if (uBiomeId == 3) {
        vec3 mossCol = mix(tex * uColor.rgb, vec3(0.32, 0.74, 0.52), crest * 0.38);
        lit = mossCol * hemiFill * (0.66 + 0.42 * ndotl * shadow)
            + envRefl * fresnel * 0.18
            + vec3(0.92, 1.0, 0.98) * (pow(ndoth, 34.0) * 0.42 * shadow);
    } else if (uBiomeId == 4) {
        vec3 basalt = mix(vec3(0.18, 0.14, 0.15), vec3(0.30, 0.22, 0.20), tex.r * 0.65);
        float lavaSeam = smoothstep(0.76, 0.96, sin((vWorldPos.x + vWorldPos.y) * 2.2) * 0.5 + 0.5);
        float pulse = 0.72 + 0.28 * sin(uTime * 3.6 + vWorldPos.y * 0.5);
        lit = basalt * (0.64 + 0.44 * ndotl * shadow)
            + vec3(1.0, 0.52, 0.10) * lavaSeam * crest * pulse * 0.58
            + vec3(1.0, 0.82, 0.58) * (pow(ndoth, 26.0) * 0.32 * shadow + fresnel * 0.18);
    } else if (uBiomeId == 1) {
        vec3 honeyWood = tex * mix(uColor.rgb, vec3(1.0, 0.69, 0.26), crest * 0.84);
        lit = honeyWood * hemiFill * (0.68 + 0.40 * ndotl * shadow)
            + envRefl * fresnel * 0.18
            + vec3(1.0, 0.95, 0.72) * (satinSpec + crest * 0.22);
    } else if (uBiomeId == 6) {
        vec3 driftCol = mix(tex * uColor.rgb, vec3(0.36, 0.90, 0.94), crest * 0.30);
        lit = driftCol * hemiFill * (0.68 + 0.40 * ndotl * shadow)
            + envRefl * fresnel * 0.20
            + vec3(0.92, 1.0, 0.98) * (pow(ndoth, 36.0) * 0.42 * shadow + crest * 0.16);
    } else if (uBiomeId == 8) {
        // Helter-skelter rails: red-and-cream barber stripes with a gold crest.
        float stripe = step(0.5, fract((vWorldPos.x + vWorldPos.y + vWorldPos.z) * 0.32));
        vec3 stripeCol = mix(vec3(0.88, 0.14, 0.18), vec3(1.0, 0.92, 0.80), stripe);
        stripeCol = mix(stripeCol, vec3(1.0, 0.80, 0.30), smoothstep(0.86, 1.0, n.z) * 0.6);
        lit = stripeCol * hemiFill * (0.66 + 0.42 * ndotl * shadow)
            + envRefl * fresnel * 0.18
            + vec3(1.0, 0.92, 0.76) * (satinSpec * 1.3 + crest * 0.14);
    } else if (uBiomeId == 7) {
        vec3 timberCol = mix(tex * uColor.rgb, vec3(0.24, 0.64, 0.30), crest * 0.42);
        lit = timberCol * hemiFill * (0.66 + 0.42 * ndotl * shadow)
            + envRefl * fresnel * 0.16
            + vec3(1.0, 0.95, 0.80) * (satinSpec + crest * 0.16);
    } else {
        vec3 base = tex * uColor.rgb;
        lit = base * hemiFill * (0.66 + 0.42 * ndotl * shadow)
            + envRefl * fresnel * 0.16
            + vec3(1.0, 0.96, 0.88) * (satinSpec + crest * 0.16);
    }
    fragColor = vec4(finishRail(lit, ndotl, shadow, satinSpec), 1.0);
    return;
}`;

const BRASS = `if (uMaterial == 2) {
    vec2 brassUv = vec2((vWorldPos.x + vWorldPos.y) * uTexScale, vUv.y);
    vec3 tex = texture(uTex, brassUv).rgb;
    // Brushed brass reflects a cool horizon between two warm bands of light.
    float horizon = reflect(-viewDir, n).z;
    float band = smoothstep(-0.24, 0.26, horizon);
    vec3 brass = mix(vec3(0.54, 0.29, 0.105), vec3(1.0, 0.79, 0.37), band);
    float strip = 1.0 - smoothstep(0.0, 0.16, abs(horizon + 0.38));
    vec3 lit = brass * (vec3(0.54) + 0.64 * tex) * uColor.rgb * (0.67 + 0.45 * ndotl * shadow)
        + envRefl * vec3(0.28, 0.20, 0.12) * (0.48 + fresnel)
        + vec3(1.0, 0.86, 0.55) * (0.38 * strip + pow(ndoth, 46.0) * 0.86 * shadow + uPulse * 0.30);
    fragColor = vec4(lit, 1.0);
    return;
}`;

const COMPOSITE = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSceneTex;
uniform sampler2D uBloomTex;
uniform vec4 uUvScaleMax;
uniform float uBloomStrength;
uniform float uSpeedLines;
uniform float uTime;
out vec4 fragColor;


vec3 agxDefaultContrastApprox(vec3 x) {
    vec3 x2 = x * x;
    vec3 x4 = x2 * x2;
    return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
}

vec3 agxTonemap(vec3 val) {
    const mat3 agxMat = mat3(
        0.842479062253094, 0.0423282422610123, 0.0423756549057051,
        0.0784335999999992, 0.878468636469772, 0.0784336,
        0.0792237451477643, 0.0791661274605434, 0.879142973793104
    );
    const mat3 agxInvMat = mat3(
        1.19687900512017, -0.0528968517574562, -0.0529716355144438,
        -0.0980208811401368, 1.15190312990417, -0.0980434501171241,
        -0.0990297440797205, -0.0989611768448433, 1.15107367264116
    );
    vec3 v = max(val, vec3(1e-6));
    v = agxMat * v;
    v = clamp((log2(v) + 12.47393) / 16.5, 0.0, 1.0);
    v = agxDefaultContrastApprox(v);
    return clamp(agxInvMat * v, 0.0, 1.0);
}

vec3 gradeScene(vec3 scene, vec3 bloom) {
    vec3 hdr = scene * 1.02 + bloom * clamp(1.0 - scene * 0.35, 0.25, 1.0);
    return mix(clamp(hdr, 0.0, 1.0), agxTonemap(hdr * hdr), 0.30);
}

void main() {
    vec2 sceneUv = min(vUv * uUvScaleMax.xy, uUvScaleMax.zw);
    vec3 scene = texture(uSceneTex, sceneUv).rgb;
    vec3 bloom = texture(uBloomTex, vUv).rgb;
    vec3 outCol = gradeScene(scene, bloom * uBloomStrength);
    vec2 centered = vUv * 2.0 - 1.0;
    float r = length(centered);
    if (uSpeedLines > 0.04 && r > 0.70) {
        float ang = atan(centered.y, centered.x);
        float streak = pow(max(0.0, sin(ang * 38.0 + sin(uTime * 26.0 + ang * 7.0) * 2.2)), 14.0);
        float edgeMask = smoothstep(0.70, 1.18, r) * uSpeedLines;
        outCol = clamp(outCol + vec3(0.96, 0.99, 1.00) * streak * edgeMask * 0.44, 0.0, 1.0);
    }
    float vig = 1.0 - smoothstep(0.66, 1.32, r) * 0.08;
    fragColor = vec4(outCol * vig, 1.0);
}`;

const UPSCALE = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSceneTex;
// xy: share of the target drawn this frame (dynamic resolution); zw: last sample point inside it.
uniform vec4 uUvScaleMax;
out vec4 fragColor;


vec3 agxDefaultContrastApprox(vec3 x) {
    vec3 x2 = x * x;
    vec3 x4 = x2 * x2;
    return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
}

vec3 agxTonemap(vec3 val) {
    const mat3 agxMat = mat3(
        0.842479062253094, 0.0423282422610123, 0.0423756549057051,
        0.0784335999999992, 0.878468636469772, 0.0784336,
        0.0792237451477643, 0.0791661274605434, 0.879142973793104
    );
    const mat3 agxInvMat = mat3(
        1.19687900512017, -0.0528968517574562, -0.0529716355144438,
        -0.0980208811401368, 1.15190312990417, -0.0980434501171241,
        -0.0990297440797205, -0.0989611768448433, 1.15107367264116
    );
    vec3 v = max(val, vec3(1e-6));
    v = agxMat * v;
    v = clamp((log2(v) + 12.47393) / 16.5, 0.0, 1.0);
    v = agxDefaultContrastApprox(v);
    return clamp(agxInvMat * v, 0.0, 1.0);
}

vec3 gradeScene(vec3 scene, vec3 bloom) {
    vec3 hdr = scene * 1.02 + bloom * clamp(1.0 - scene * 0.35, 0.25, 1.0);
    return mix(clamp(hdr, 0.0, 1.0), agxTonemap(hdr * hdr), 0.30);
}

void main() {
    vec2 uv = min(vUv * uUvScaleMax.xy, uUvScaleMax.zw);
    vec3 scene = texture(uSceneTex, uv).rgb;
    vec3 outCol = gradeScene(scene, vec3(0.0));
    vec2 centered = vUv * 2.0 - 1.0;
    float r = length(centered);
    float vig = 1.0 - smoothstep(0.66, 1.32, r) * 0.08;
    fragColor = vec4(outCol * vig, 1.0);
}`;

// Upgraded MAT_ABYSS_CHASM (uMaterial == 12) + new MAT_DIORAMA_WORLD (uMaterial == 29)
const UPGRADED_MAT12_BLOCK = `if (uMaterial == 12) {
    vec2 wp = vWorldPos.xy;
    vec3 deep = uColor.rgb;
    vec3 light = uAccent.rgb;
    vec3 seaCol;
    if (uBiomeId == 0 || uBiomeId == 5) {
        vec2 q = wp * 0.048 + vec2(uTime * 0.012, uTime * 0.005);
        float b = seaFbm(q) * 0.72 + seaFbm(q * 2.15 + vec2(3.1, 7.4)) * 0.28;
        float bx = seaFbm(q + vec2(0.05, 0.0));
        float by = seaFbm(q + vec2(0.0, 0.05));
        vec3 cloudN = normalize(vec3((b - bx) * 18.0, (b - by) * 18.0, 1.0));
        float sunL = clamp(dot(cloudN, sunDir), 0.0, 1.0);
        float puff = smoothstep(0.34, 0.62, b);
        float gap = 1.0 - smoothstep(0.24, 0.42, b);
        vec3 rimCol = (uBiomeId == 0) ? vec3(1.00, 0.86, 0.54) : vec3(0.84, 0.94, 1.00);
        seaCol = mix(deep, light, puff);
        seaCol *= mix(0.66, 1.18, sunL);
        seaCol += rimCol * pow(sunL, 4.5) * ((uBiomeId == 0) ? 0.24 : 0.36) * puff;
        if (uBiomeId == 0) {
            float river = 1.0 - smoothstep(0.0, 0.14, abs(sin(wp.y * 0.055) * 0.45 + wp.x * 0.018));
            vec3 valleyCol = mix(vec3(0.14, 0.26, 0.38), vec3(0.96, 0.66, 0.30), river * 0.55);
            seaCol = mix(seaCol, valleyCol, gap * 0.72);
        } else {
            vec2 vCell = floor(wp * 0.28);
            float vLit = step(0.82, seaHash(vCell)) * (0.65 + 0.35 * sin(uTime * 2.8 + seaHash(vCell + 2.1) * 20.0));
            vec3 valleyCol = deep * 0.68 + vec3(1.00, 0.82, 0.36) * vLit * 0.95;
            seaCol = mix(seaCol, valleyCol, gap * 0.70);
        }
    } else if (uBiomeId == 1) {
        vec2 q = wp * 0.055 + vec2(sin(wp.y * 0.035 + uTime * 0.12) * 0.4, uTime * 0.012);
        float swirl = seaFbm(q);
        vec2 hUv = wp * 0.18;
        vec2 hr = vec2(1.0, 1.732);
        vec2 hh = hr * 0.5;
        vec2 ha = mod(hUv, hr) - hh;
        vec2 hb = mod(hUv - hh, hr) - hh;
        vec2 hgv = abs((dot(ha, ha) < dot(hb, hb)) ? ha : hb);
        float hexEdge = smoothstep(0.42, 0.49, max(dot(hgv, normalize(vec2(1.0, 1.732))), hgv.x));
        seaCol = mix(deep, light, smoothstep(0.24, 0.78, swirl));
        seaCol = mix(seaCol, vec3(1.00, 0.95, 0.62), hexEdge * 0.34);
        seaCol += vec3(1.00, 0.96, 0.76) * pow(clamp(swirl, 0.0, 1.0), 4.0) * 0.22;
    } else if (uBiomeId == 2) {
        float f = seaFbm(wp * 0.072);
        float detail = seaNoise(wp * 0.22);
        float floe = smoothstep(0.50, 0.56, f);
        float shelf = smoothstep(0.42, 0.52, f) * (1.0 - floe);
        float snowTop = smoothstep(0.58, 0.74, f + detail * 0.14) * floe;
        float waterGlint = pow(clamp(sin(wp.x * 0.55 + uTime * 1.1) * cos(wp.y * 0.48 - uTime * 0.8), 0.0, 1.0), 8.0);
        seaCol = mix(deep, vec3(0.18, 0.68, 0.92), shelf * 0.82);
        seaCol = mix(seaCol, mix(vec3(0.76, 0.93, 1.00), light, snowTop), floe);
        seaCol += vec3(0.90, 0.98, 1.00) * waterGlint * (1.0 - floe) * 0.34;
    } else if (uBiomeId == 3) {
        vec2 flowUv = vec2(wp.x * 0.085, wp.y * 0.042 + uTime * 0.14);
        float current = seaFbm(flowUv);
        float streak = pow(smoothstep(0.50, 0.84, seaFbm(vec2(wp.x * 0.18, wp.y * 0.055 + uTime * 0.24))), 2.2);
        vec2 poolCell = floor(wp * 0.065);
        vec2 poolLoc = fract(wp * 0.065) - 0.5;
        float poolR = length(poolLoc);
        float foamRing = smoothstep(0.06, 0.01, abs(poolR - fract(uTime * 0.28 + seaHash(poolCell)) * 0.42))
                       * (1.0 - poolR * 1.8) * step(0.55, seaHash(poolCell + 3.7));
        seaCol = mix(deep, light, smoothstep(0.24, 0.78, current));
        seaCol = mix(seaCol, vec3(0.92, 1.00, 1.00), clamp(streak * 0.58 + foamRing * 0.55, 0.0, 0.85));
    } else if (uBiomeId == 4) {
        vec2 flow = wp * 0.055 + vec2(0.0, uTime * 0.016);
        float a = seaFbm(flow);
        float b = seaFbm(flow * 2.1 + vec2(4.2, -1.7));
        float river = 1.0 - smoothstep(0.0, 0.11, abs(a - 0.50));
        float crack = 1.0 - smoothstep(0.0, 0.045, abs(b - 0.48));
        float hotCore = 1.0 - smoothstep(0.0, 0.040, abs(a - 0.50));
        float pulse = 0.82 + 0.18 * sin(uTime * 1.9 + wp.x * 0.22 + wp.y * 0.14);
        seaCol = mix(deep, deep * 1.45, b);
        seaCol += light * clamp(river * 1.05 + crack * 0.55, 0.0, 1.3) * pulse;
        seaCol += vec3(1.00, 0.92, 0.42) * hotCore * pulse * 0.85;
    } else if (uBiomeId == 6) {
        vec2 q = wp * 0.11;
        float reefMap = seaFbm(wp * 0.032 + vec2(1.4, -2.1));
        float sandbar = smoothstep(0.46, 0.72, reefMap);
        float coralPatch = smoothstep(0.62, 0.80, reefMap) * smoothstep(0.40, 0.70, seaNoise(wp * 0.16));
        float foamRing = smoothstep(0.045, 0.01, abs(reefMap - 0.54)) * 0.52;
        float w1 = sin(q.x * 3.1 + uTime * 1.05 + seaFbm(q * 0.6) * 4.0);
        float w2 = sin(q.y * 2.4 - uTime * 0.82 + seaFbm(q.yx * 0.55) * 4.0);
        float glint = pow(clamp(w1 * w2, 0.0, 1.0), 5.0);
        float causticA = pow(1.0 - abs(sin(seaFbm(q * 1.35 + vec2(uTime * 0.06, -uTime * 0.04)) * 10.5)), 6.0);
        float causticB = pow(1.0 - abs(cos(seaFbm(q * 1.85 - vec2(uTime * 0.05, uTime * 0.07)) * 9.0)), 6.0);
        float caustic = max(causticA, causticB * 0.75);
        seaCol = mix(deep, light, sandbar);
        seaCol = mix(seaCol, vec3(0.96, 0.64, 0.48), coralPatch * 0.42);
        seaCol += vec3(0.76, 1.00, 1.00) * caustic * (0.20 + 0.24 * sandbar);
        seaCol = mix(seaCol, vec3(0.95, 1.00, 1.00), foamRing);
        seaCol += vec3(1.00, 0.99, 0.92) * glint * 0.48;
    } else if (uBiomeId == 8) {
        vec2 q = wp * 0.10;
        float w1 = sin(q.x * 2.7 + uTime * 0.78 + seaFbm(q * 0.6) * 4.0);
        float w2 = sin(q.y * 2.1 - uTime * 0.66 + seaFbm(q.yx * 0.5) * 4.0);
        float glint = pow(clamp(w1 * w2, 0.0, 1.0), 7.0);
        float swell = seaFbm(wp * 0.042 + vec2(uTime * 0.012, 0.0));
        seaCol = mix(deep, light, smoothstep(0.28, 0.78, swell));
        seaCol += vec3(0.88, 0.90, 1.00) * glint * 0.36;
        float bulbs = pow(clamp(sin(wp.y * 0.9 + w1 * 2.0) * 0.5 + 0.5, 0.0, 1.0), 10.0)
            * (1.0 - smoothstep(4.0, 26.0, abs(abs(wp.x) - 12.0)));
        vec3 bulbCol = mix(vec3(1.00, 0.74, 0.34), vec3(1.00, 0.38, 0.58), step(0.5, fract(wp.y * 0.14)));
        seaCol += bulbCol * bulbs * 0.40;
    } else {
        float c1 = seaFbm(wp * 0.095);
        float c2 = seaNoise(wp * 0.24);
        float cLit = seaFbm(wp * 0.095 + vec2(0.08, 0.07));
        float crown = smoothstep(0.34, 0.66, c1 * 0.76 + c2 * 0.24);
        float shade = clamp((c1 - cLit) * 5.8 + 0.64, 0.32, 1.28);
        float sunDapple = smoothstep(0.62, 0.86, seaNoise(wp * 0.045 + vec2(uTime * 0.008, 0.0)));
        float brook = 1.0 - smoothstep(0.0, 0.09, abs(sin(wp.y * 0.06) * 0.55 + wp.x * 0.025));
        seaCol = mix(deep, light, crown) * shade;
        seaCol += vec3(0.34, 0.42, 0.10) * sunDapple * 0.36;
        seaCol = mix(seaCol, vec3(0.18, 0.66, 0.76), brook * 0.58);
    }
    float edgeX = 1.0 - smoothstep(0.88, 1.0, abs(vUv.x * 2.0 - 1.0));
    float edgeY = smoothstep(0.0, 0.04, vUv.y) * (1.0 - smoothstep(0.96, 1.0, vUv.y));
    float camDist = length(vWorldPos.xy - uCameraPos.xy);
    float horizonFade = 1.0 - smoothstep(125.0, 185.0, camDist);
    float outAlpha = edgeX * edgeY * horizonFade * uColor.a;
    if (outAlpha < 0.01) discard;
    fragColor = vec4(seaCol, outAlpha);
    return;
}

if (uMaterial == 29) {
    float v = vUv.y;
    float around = vUv.x * 6.2831853;
    float polish = 0.08;
    vec3 paint;
    vec3 glow = vec3(0.0);
    if (v < 0.08) {
        float grain = 0.94 + 0.08 * sin(vWorldPos.x * 4.5 + vWorldPos.y * 3.8);
        paint = vec3(0.96, 0.87, 0.66) * grain;
    } else if (v < 0.16) {
        float caustic = 0.5 + 0.5 * sin(vWorldPos.x * 2.4 + vWorldPos.y * 2.1 + uTime * 1.4);
        paint = mix(vec3(0.08, 0.66, 0.74), vec3(0.32, 0.94, 0.92), caustic * 0.55 + max(n.z, 0.0) * 0.35);
        polish = 0.36;
    } else if (v < 0.24) {
        float rings = 0.88 + 0.16 * cos(vWorldPos.z * 7.0 + sin(around * 2.0));
        paint = vec3(0.46, 0.28, 0.15) * rings;
    } else if (v < 0.32) {
        float vein = 0.90 + 0.14 * sin(vUv.x * 28.0);
        paint = mix(vec3(0.11, 0.44, 0.22), vec3(0.34, 0.78, 0.28), clamp(max(n.z, 0.0) * 0.75 + 0.25 * vUv.x, 0.0, 1.0)) * vein;
        glow = paint * (0.04 + 0.12 * fresnel);
    } else if (v < 0.40) {
        float pore = 0.92 + 0.10 * sin(around * 9.0 + vWorldPos.z * 6.0);
        paint = mix(vec3(0.94, 0.36, 0.38), vec3(1.00, 0.64, 0.48), max(n.z, 0.0)) * pore;
        polish = 0.18;
    } else if (v < 0.48) {
        float strata = 0.5 + 0.5 * cos(vWorldPos.z * 2.2 + around * 3.0);
        paint = mix(vec3(0.22, 0.31, 0.46), vec3(0.44, 0.56, 0.70), strata * 0.45 + max(n.z, 0.0) * 0.45);
    } else if (v < 0.56) {
        paint = mix(vec3(0.74, 0.88, 0.99), vec3(0.98, 0.99, 1.00), clamp(n.z * 0.65 + 0.35, 0.0, 1.0));
        polish = 0.20;
    } else if (v < 0.64) {
        paint = mix(vec3(0.24, 0.72, 0.96), vec3(0.84, 0.97, 1.00), clamp(fresnel * 0.65 + max(n.z, 0.0) * 0.35, 0.0, 1.0));
        polish = 0.82;
        glow = vec3(0.24, 0.78, 0.98) * fresnel * 0.32;
    } else if (v < 0.72) {
        float band = 0.5 + 0.5 * sin(vWorldPos.z * 3.2);
        paint = mix(vec3(0.68, 0.38, 0.22), vec3(0.90, 0.64, 0.38), band * 0.55 + max(n.z, 0.0) * 0.35);
    } else if (v < 0.80) {
        float cascade = 0.5 + 0.5 * sin(vWorldPos.z * 5.2 + uTime * 8.5 + sin(vUv.x * 16.0));
        paint = mix(vec3(0.36, 0.88, 0.96), vec3(0.96, 1.00, 1.00), 0.45 + 0.55 * cascade);
        glow = vec3(0.54, 0.96, 1.00) * (0.28 + 0.26 * cascade);
        polish = 0.55;
    } else if (v < 0.87) {
        float rib = 0.86 + 0.16 * cos(around * 10.0);
        paint = mix(vec3(0.14, 0.11, 0.14), vec3(0.28, 0.22, 0.24), max(n.z, 0.0)) * rib;
        polish = 0.22;
    } else if (v < 0.92) {
        float flow = 0.5 + 0.5 * sin(vWorldPos.z * 3.6 + uTime * 3.8 + around * 2.0);
        paint = mix(vec3(0.98, 0.28, 0.04), vec3(1.00, 0.86, 0.24), flow);
        glow = paint * (0.90 + 0.35 * flow);
    } else if (v < 0.955) {
        float weave = 0.5 + 0.5 * cos(around * 18.0 + vWorldPos.z * 6.0);
        paint = mix(vec3(0.88, 0.52, 0.08), vec3(1.00, 0.82, 0.28), weave * 0.45 + max(n.z, 0.0) * 0.45);
        polish = 0.65;
    } else if (v < 0.985) {
        float twinkle = 0.88 + 0.12 * sin(uTime * 2.4 + vWorldPos.y * 0.6);
        paint = vec3(1.00, 0.88, 0.48);
        glow = vec3(1.00, 0.78, 0.30) * (0.85 * twinkle);
        polish = 0.75;
    } else {
        paint = uColor.rgb;
        polish = 0.42;
    }
    vec3 envR = texture(uEnvCube, reflect(-viewDir, n)).rgb;
    float wrap = clamp(dot(n, sunDir) * 0.62 + 0.38, 0.0, 1.0);
    vec3 litD = paint * hemiFill * (0.62 + 0.48 * wrap)
        + polish * (envR * (0.12 + 0.22 * fresnel)
        + vec3(1.0, 0.97, 0.86) * pow(ndoth, 30.0) * 0.54)
        + glow;
    fragColor = vec4(litD, uColor.a);
    return;
}`;

// Match only the full programs. Renderer recovery shaders must remain untouched.
function section(src, start, end, replacement) {
  const a = src.indexOf(start);
  if (a < 0) return src;
  const b = src.indexOf(end, a + start.length);
  if (b < 0) return src;
  return src.slice(0, a) + replacement + '\n' + src.slice(b);
}

export function upgradeShaderSource(src) {
  if (typeof src !== 'string') return src;
  if (src.includes('uniform int uFinishStyle;') && src.includes('uniform float uRollAngle;')) return MARBLE_FRAG;
  if (src.includes('uniform float uShadeMode;') && src.includes('uniform vec3 uSphere;')) return SPRITE_FRAG;
  if (src.includes('uniform float uFogMix') && src.includes('uniform float uScroll')) {
    return UPGRADED_SKY_FRAG;
  }
  if (src.includes('out vec4 vLightSpacePos') && src.includes('uniform mat4 uModel')) return MESH_VERT;
  if (src.includes('vec3 agxTonemap(') && src.includes('uniform sampler2D uSceneTex')) {
    return src.includes('uniform sampler2D uBloomTex') ? COMPOSITE : UPSCALE;
  }
  if (!src.includes('void shadeSurface()') || src.includes('vec3 finishShoulder(')) return src;
  let out = section(src, 'float sampleSunShadow(', 'if (uMaterial == 4)', SURFACE_LIGHT);
  out = section(out, 'if (uMaterial == 12)', 'if (uMaterial == 13)', UPGRADED_MAT12_BLOCK);
  out = section(out, 'if (uMaterial == 0)', '// Material 24:', TRACK);
  return section(out, 'if (uMaterial == 2)', '// Material 3:', BRASS);
}

// =========================================================================
// Procedural 3D Diorama Mesh Sculptor (1:1 port of BiomeDioramaMeshes3D.kt)
// =========================================================================
const FIN = {
  SAND: 0.04,
  REEF_AQUA: 0.12,
  BARK: 0.20,
  FOLIAGE: 0.28,
  CORAL: 0.36,
  SLATE: 0.44,
  SNOW: 0.52,
  ICE: 0.60,
  SANDSTONE: 0.68,
  WATERFALL: 0.76,
  BASALT: 0.84,
  LAVA: 0.90,
  HONEY_WAX: 0.94,
  WARM_GLOW: 0.97,
  ACCENT: 1.00,
};

function makeSculptor() {
  const verts = [];
  const put = (p, nx, ny, nz, u, f) => {
    verts.push(p[0], p[1], p[2], nx, ny, nz, Math.max(0, Math.min(1, u)), f);
  };
  const tri = (a, b, c, finish, ua, ub, uc) => {
    const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
    const acx = c[0] - a[0], acy = c[1] - a[1], acz = c[2] - a[2];
    const x = aby * acz - abz * acy;
    const y = abz * acx - abx * acz;
    const z = abx * acy - aby * acx;
    const len = Math.hypot(x, y, z);
    if (len < 1e-6) return;
    const nx = x / len, ny = y / len, nz = z / len;
    put(a, nx, ny, nz, ua, finish);
    put(b, nx, ny, nz, ub, finish);
    put(c, nx, ny, nz, uc, finish);
  };
  const quad = (a, b, c, d, finish, u0 = 0, u1 = 1) => {
    tri(a, b, c, finish, u0, u1, u1);
    tri(a, c, d, finish, u0, u1, u0);
  };
  const sweep = (count, finish, rings, fn) => {
    let prev = null;
    for (const r of rings) {
      const row = new Array(count);
      for (let i = 0; i < count; i++) row[i] = fn(r, (i * 2 * PI) / count);
      if (prev) {
        for (let i = 0; i < count; i++) {
          const next = (i + 1) % count;
          const u0 = i / count, u1 = (i + 1) / count;
          tri(prev[i], prev[next], row[next], finish, u0, u1, u1);
          tri(prev[i], row[next], row[i], finish, u0, u1, u0);
        }
      }
      prev = row;
    }
  };
  const turn = (segs, finish, rings) => sweep(segs, finish, rings, (r, a) => [
    (r[2] || 0) + r[1] * Math.cos(a),
    (r[3] || 0) + r[1] * Math.sin(a),
    r[0],
  ]);
  const addBlock = (cx, cy, z0, hx, hy, z1, finish) => {
    const x0 = cx - hx, x1 = cx + hx, y0 = cy - hy, y1 = cy + hy;
    const p000 = [x0, y0, z0], p100 = [x1, y0, z0], p110 = [x1, y1, z0], p010 = [x0, y1, z0];
    const p001 = [x0, y0, z1], p101 = [x1, y0, z1], p111 = [x1, y1, z1], p011 = [x0, y1, z1];
    quad(p001, p101, p111, p011, finish);
    quad(p000, p010, p110, p100, finish);
    quad(p000, p100, p101, p001, finish);
    quad(p110, p010, p011, p111, finish);
    quad(p010, p000, p001, p011, finish);
    quad(p100, p110, p111, p101, finish);
  };
  const addArch = (finish, spanHalfX, peakZ, tubeRx, tubeRy, steps = 12, ringSegs = 10) => {
    let prev = null;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const ang = PI * (1 - t);
      const cx = Math.cos(ang) * spanHalfX;
      const cz = Math.sin(ang) * peakZ;
      const tx = Math.sin(ang) * spanHalfX;
      const tz = Math.cos(ang) * peakZ;
      const tLen = Math.max(1e-4, Math.hypot(tx, tz));
      const nx = tz / tLen, nz = -tx / tLen;
      const endF = 1 + 0.45 * (1 - Math.sin(t * PI));
      const rx = tubeRx * endF, ry = tubeRy * endF;
      const row = new Array(ringSegs);
      for (let k = 0; k < ringSegs; k++) {
        const phi = (k * 2 * PI) / ringSegs;
        const c = Math.cos(phi), sn = Math.sin(phi);
        const rib = 1 + 0.08 * Math.cos(3 * phi + s * 0.7);
        row[k] = [cx + nx * c * rx * rib, sn * ry * rib, cz + nz * c * rx * rib];
      }
      if (prev) {
        for (let k = 0; k < ringSegs; k++) {
          const next = (k + 1) % ringSegs;
          const u0 = k / ringSegs, u1 = (k + 1) / ringSegs;
          tri(prev[k], prev[next], row[next], finish, u0, u1, u1);
          tri(prev[k], row[next], row[k], finish, u0, u1, u0);
        }
      }
      prev = row;
    }
  };
  return { verts, tri, quad, sweep, turn, addBlock, addArch, build: () => new Float32Array(verts) };
}

export function buildDioramaMeshData() {
  const build = (fn) => { const s = makeSculptor(); fn(s); return s.build(); };

  const atollIsland = build((s) => {
    s.sweep(16, FIN.REEF_AQUA, [[-0.30, 4.90], [-0.08, 4.55], [0.10, 3.85]], (r, a) => {
      const l = 1 + 0.14 * Math.sin(3 * a) + 0.09 * Math.cos(5 * a + 0.6);
      return [r[1] * l * Math.cos(a), r[1] * l * 0.84 * Math.sin(a), r[0]];
    });
    s.sweep(16, FIN.SAND, [[0.06, 3.85, 0, 0], [0.32, 3.35, 0, 0], [0.68, 2.45, 0, 0], [0.94, 1.35, 0.25, -0.15], [1.06, 0, 0.25, -0.15]], (r, a) => {
      const d = 1 + 0.12 * Math.sin(3 * a + 0.4) + 0.07 * Math.cos(4 * a);
      return [r[2] + r[1] * d * Math.cos(a), r[3] + r[1] * d * 0.86 * Math.sin(a), r[0]];
    });
    s.sweep(12, FIN.SLATE, [[0.28, 1.25, -1.45, 0.55], [0.95, 1.05, -1.40, 0.50], [1.55, 0.62, -1.32, 0.44], [1.82, 0, -1.28, 0.42]], (r, a) => {
      const j = 1 + 0.16 * Math.cos(4 * a + r[0] * 2);
      return [r[2] + r[1] * j * Math.cos(a), r[3] + r[1] * j * Math.sin(a), r[0]];
    });
    for (let c = 0; c < 3; c++) {
      const ca = c * 2.1 + 0.5, cx = Math.cos(ca) * 2.65, cy = Math.sin(ca) * 2.15;
      s.turn(10, FIN.CORAL, [[0.08, 0.52, cx, cy], [0.42, 0.68, cx, cy], [0.74, 0.42, cx, cy], [0.92, 0, cx, cy]]);
    }
  });

  const palmTree = build((s) => {
    s.sweep(10, FIN.BARK, [
      [-0.20, 0.44, 0, 0], [0.70, 0.34, 0.18, 0.05], [1.75, 0.28, 0.46, 0.14],
      [2.90, 0.24, 0.82, 0.22], [4.15, 0.19, 1.15, 0.28], [5.25, 0.16, 1.32, 0.30], [5.55, 0.05, 1.36, 0.31],
    ], (r, a) => {
      const f = 1 + 0.07 * Math.cos(5 * a + r[0] * 3.5);
      return [r[2] + r[1] * f * Math.cos(a), r[3] + r[1] * f * Math.sin(a), r[0]];
    });
    const topX = 1.34, topY = 0.30, topZ = 5.28;
    for (let c = 0; c < 3; c++) {
      const ca = c * 2.094, ox = topX + Math.cos(ca) * 0.24, oy = topY + Math.sin(ca) * 0.24;
      s.turn(8, FIN.BARK, [[topZ - 0.34, 0, ox, oy], [topZ - 0.24, 0.20, ox, oy], [topZ - 0.06, 0.18, ox, oy], [topZ + 0.04, 0, ox, oy]]);
    }
    for (let f = 0; f < 7; f++) {
      const yaw = (f * 2 * PI) / 7 + 0.22;
      const dx = Math.cos(yaw), dy = Math.sin(yaw), sx = -dy, sy = dx;
      const len = f % 2 === 0 ? 3.15 : 2.65, lift = f % 2 === 0 ? 1.05 : 1.42;
      const segs = 7;
      for (let i = 0; i < segs; i++) {
        const t0 = i / segs, t1 = (i + 1) / segs;
        const r0 = t0 * len, r1 = t1 * len;
        const z0 = topZ + lift * Math.sin(t0 * 2.15) - 1.35 * t0 * t0;
        const z1 = topZ + lift * Math.sin(t1 * 2.15) - 1.35 * t1 * t1;
        const w0 = 0.54 * Math.max(0.08, Math.sin(t0 * PI)) * (1 - 0.18 * t0);
        const w1 = i === segs - 1 ? 0 : 0.54 * Math.max(0.06, Math.sin(t1 * PI)) * (1 - 0.18 * t1);
        const m0 = [topX + dx * r0, topY + dy * r0, z0 + 0.09];
        const m1 = [topX + dx * r1, topY + dy * r1, z1 + 0.09];
        const l0 = [topX + dx * r0 + sx * w0, topY + dy * r0 + sy * w0, z0 - w0 * 0.42];
        const l1 = [topX + dx * r1 + sx * w1, topY + dy * r1 + sy * w1, z1 - w1 * 0.42];
        const rg0 = [topX + dx * r0 - sx * w0, topY + dy * r0 - sy * w0, z0 - w0 * 0.42];
        const rg1 = [topX + dx * r1 - sx * w1, topY + dy * r1 - sy * w1, z1 - w1 * 0.42];
        s.tri(m0, l0, l1, FIN.FOLIAGE, t0, t0, t1);
        s.tri(m0, l1, m1, FIN.FOLIAGE, t0, t1, t1);
        s.tri(m0, m1, rg1, FIN.FOLIAGE, t0, t1, t1);
        s.tri(m0, rg1, rg0, FIN.FOLIAGE, t0, t1, t0);
        s.tri(m0, l1, l0, FIN.FOLIAGE, t0, t1, t0);
        s.tri(m0, m1, l1, FIN.FOLIAGE, t0, t1, t1);
        s.tri(m0, rg1, m1, FIN.FOLIAGE, t0, t1, t1);
        s.tri(m0, rg0, rg1, FIN.FOLIAGE, t0, t0, t1);
      }
    }
  });

  const coralArch = build((s) => {
    s.addArch(FIN.SLATE, 3.2, 4.4, 0.78, 1.05, 12, 10);
    for (const sign of [-1, 1]) {
      const fx = sign * 3.15;
      s.sweep(12, FIN.REEF_AQUA, [[-0.3, 2.2, fx, 0], [0.35, 1.85, fx, 0], [0.62, 0, fx, 0]], (r, a) => {
        const k = 1 + 0.14 * Math.cos(3 * a);
        return [r[2] + r[1] * k * Math.cos(a), r[3] + r[1] * k * Math.sin(a), r[0]];
      });
      s.turn(10, FIN.CORAL, [[0.45, 0.72, fx, 0.55], [1.35, 0.55, fx * 0.96, 0.58], [2.05, 0.28, fx * 0.92, 0.60], [2.35, 0, fx * 0.92, 0.60]]);
    }
    s.turn(10, FIN.CORAL, [[4.65, 0.85, 0.2, 0], [5.30, 0.65, 0.25, 0.08], [5.75, 0, 0.28, 0.1]]);
  });

  const alpinePeak = build((s) => {
    s.sweep(12, FIN.SLATE, [[-0.20, 4.40, 0, 0], [1.80, 3.65, 0.18, -0.10], [4.20, 2.65, 0.30, -0.12], [6.40, 1.72, 0.15, -0.05]], (r, a) => {
      const rg = 1 + 0.24 * Math.cos(3 * a + 0.3) + 0.11 * Math.sin(5 * a);
      return [r[2] + r[1] * rg * Math.cos(a), r[3] + r[1] * rg * 0.90 * Math.sin(a), r[0]];
    });
    s.sweep(12, FIN.SNOW, [[5.85, 1.98, 0.15, -0.05], [7.80, 1.32, 0.08, 0.05], [9.80, 0.56, 0.22, 0.10], [11.20, 0, 0.30, 0.12]], (r, a) => {
      const rg = 1 + 0.22 * Math.cos(3 * a + 0.3) + 0.09 * Math.sin(4 * a);
      return [r[2] + r[1] * rg * Math.cos(a), r[3] + r[1] * rg * 0.90 * Math.sin(a), r[0]];
    });
    s.sweep(10, FIN.ICE, [[-0.20, 2.35, 2.90, 1.35], [2.40, 1.75, 2.80, 1.25], [5.20, 0.85, 2.65, 1.15], [6.85, 0, 2.60, 1.10]], (r, a) => {
      const f = 1 + 0.18 * Math.cos(4 * a + 0.5);
      return [r[2] + r[1] * f * Math.cos(a), r[3] + r[1] * f * Math.sin(a), r[0]];
    });
    s.sweep(10, FIN.SNOW, [[2.20, 1.75, -2.65, -1.25], [4.40, 0.95, -2.55, -1.15], [5.90, 0, -2.45, -1.08]], (r, a) => {
      const f = 1 + 0.18 * Math.sin(3 * a);
      return [r[2] + r[1] * f * Math.cos(a), r[3] + r[1] * f * Math.sin(a), r[0]];
    });
  });

  const iceBridgeArch = build((s) => {
    s.addArch(FIN.ICE, 3.6, 5.0, 0.82, 1.12, 12, 8);
    for (const sign of [-1, 1]) {
      const fx = sign * 3.55;
      s.sweep(8, FIN.SNOW, [[-0.2, 2.1, fx, 0], [1.4, 1.55, fx, 0], [2.6, 0.72, fx, 0], [3.4, 0, fx, 0]], (r, a) => {
        const f = 1 + 0.15 * Math.cos(4 * a);
        return [r[2] + r[1] * f * Math.cos(a), r[3] + r[1] * f * Math.sin(a), r[0]];
      });
    }
  });

  const canyonMesa = build((s) => {
    s.sweep(14, FIN.SANDSTONE, [[-0.25, 4.30], [1.90, 4.05], [3.80, 3.65], [5.60, 3.35], [7.20, 3.10], [7.55, 2.95]], (r, a) => {
      const st = 1 + 0.11 * Math.sin(4 * a) + 0.06 * Math.cos(7 * a + r[0]);
      return [r[1] * st * Math.cos(a), r[1] * st * 0.86 * Math.sin(a), r[0]];
    });
    s.sweep(14, FIN.FOLIAGE, [[7.45, 3.12], [7.72, 3.24], [8.05, 2.55], [8.22, 0]], (r, a) => {
      const tf = 1 + 0.09 * Math.cos(5 * a);
      return [r[1] * tf * Math.cos(a), r[1] * tf * 0.86 * Math.sin(a), r[0]];
    });
    s.sweep(12, FIN.SANDSTONE, [[-0.25, 2.40, 3.45, -0.65], [2.60, 2.20, 3.40, -0.60], [4.25, 2.00, 3.35, -0.55]], (r, a) => {
      const st = 1 + 0.10 * Math.sin(3 * a);
      return [r[2] + r[1] * st * Math.cos(a), r[3] + r[1] * st * Math.sin(a), r[0]];
    });
    s.turn(12, FIN.FOLIAGE, [[4.20, 2.10, 3.35, -0.55], [4.52, 1.80, 3.35, -0.55], [4.68, 0, 3.35, -0.55]]);
    for (let i = 0; i < 8; i++) {
      const t0 = i / 8, t1 = (i + 1) / 8;
      const z0 = 7.75 * (1 - t0), z1 = 7.75 * (1 - t1);
      const y0 = -2.85 - 0.95 * Math.sqrt(t0), y1 = -2.85 - 0.95 * Math.sqrt(t1);
      const w0 = 1.12 * (0.86 + 0.28 * t0), w1 = 1.12 * (0.86 + 0.28 * t1);
      s.quad([-w0, y0, z0], [w0, y0, z0], [w1, y1, z1], [-w1, y1, z1], FIN.WATERFALL);
    }
    s.sweep(14, FIN.WATERFALL, [[0.05, 2.25, 0, -3.75], [0.28, 1.35, 0, -3.75], [0.36, 0, 0, -3.75]], (r, a) => {
      const fm = 1 + 0.16 * Math.sin(5 * a);
      return [r[2] + r[1] * fm * Math.cos(a), r[3] + r[1] * fm * 0.72 * Math.sin(a), r[0]];
    });
  });

  const volcanoCaldera = build((s) => {
    s.sweep(14, FIN.BASALT, [[-0.25, 5.20], [2.10, 4.15], [4.60, 3.10], [7.10, 2.25], [8.75, 1.78], [8.95, 1.48], [8.15, 1.05]], (r, a) => {
      const rb = 1 + 0.14 * Math.cos(5 * a + r[0] * 0.25) + 0.07 * Math.sin(7 * a);
      return [r[1] * rb * Math.cos(a), r[1] * rb * 0.92 * Math.sin(a), r[0]];
    });
    s.turn(12, FIN.LAVA, [[8.20, 1.25], [8.55, 0.72], [8.68, 0]]);
    for (let k = 0; k < 3; k++) {
      const ang = k * 2.15 - 1.2, dx = Math.cos(ang), dy = Math.sin(ang), sx = -dy, sy = dx;
      for (let i = 0; i < 6; i++) {
        const t0 = i / 6, t1 = (i + 1) / 6;
        const z0 = 8.65 * (1 - t0) + 0.10, z1 = 8.65 * (1 - t1) + 0.10;
        const r0 = 1.62 + t0 * 3.55, r1 = 1.62 + t1 * 3.55;
        const w0 = 0.28 + 0.16 * t0, w1 = 0.28 + 0.16 * t1;
        const sw0 = Math.sin(t0 * 6 + k) * 0.24, sw1 = Math.sin(t1 * 6 + k) * 0.24;
        s.quad(
          [dx * r0 + sx * (sw0 - w0), dy * r0 + sy * (sw0 - w0), z0],
          [dx * r0 + sx * (sw0 + w0), dy * r0 + sy * (sw0 + w0), z0],
          [dx * r1 + sx * (sw1 + w1), dy * r1 + sy * (sw1 + w1), z1],
          [dx * r1 + sx * (sw1 - w1), dy * r1 + sy * (sw1 - w1), z1],
          FIN.LAVA,
        );
      }
    }
  });

  const canopyGiant = build((s) => {
    s.sweep(14, FIN.BARK, [[-0.25, 1.95, 0, 0], [1.10, 1.25, 0, 0], [2.80, 0.92, 0.12, 0.06], [4.80, 0.72, -0.10, 0.12], [6.60, 0.48, 0, 0]], (r, a) => {
      const bt = r[0] < 2.2 ? 1 + 0.28 * Math.cos(5 * a) * (1 - (r[0] + 0.25) / 2.45) : 1;
      return [r[2] + r[1] * bt * Math.cos(a), r[3] + r[1] * bt * Math.sin(a), r[0]];
    });
    const crowns = [
      [0, 0, 7.20, 3.10, 2.35],
      [-2.05, 0.85, 5.75, 2.25, 1.75],
      [2.15, -0.75, 6.05, 2.35, 1.85],
      [0.40, 1.95, 6.40, 2.05, 1.60],
    ];
    crowns.forEach(([cx, cy, cz, rad, h], ci) => {
      s.sweep(14, FIN.FOLIAGE, [
        [cz - h * 0.45, 0, cx, cy], [cz - h * 0.22, rad * 0.84, cx, cy], [cz + h * 0.05, rad, cx, cy],
        [cz + h * 0.42, rad * 0.82, cx, cy], [cz + h * 0.78, rad * 0.46, cx, cy], [cz + h, 0, cx, cy],
      ], (r, a) => {
        const pf = 1 + 0.14 * Math.sin(5 * a + ci * 1.4) + 0.08 * Math.cos(3 * a);
        return [r[2] + r[1] * pf * Math.cos(a), r[3] + r[1] * pf * Math.sin(a), r[0]];
      });
    });
  });

  const honeyTerrace = build((s) => {
    s.turn(6, FIN.SANDSTONE, [[-0.25, 4.10], [2.40, 3.85], [4.40, 3.55], [4.50, 0]]);
    s.sweep(12, FIN.HONEY_WAX, [[4.10, 3.62], [4.55, 3.72], [4.85, 3.25], [4.95, 0]], (r, a) => {
      const dr = r[0] < 4.3 ? -0.42 * (0.5 + 0.5 * Math.sin(6 * a)) : 0;
      return [r[1] * Math.cos(a), r[1] * Math.sin(a), r[0] + dr];
    });
    s.turn(6, FIN.HONEY_WAX, [[-0.25, 1.95, 3.15, 0.90], [5.90, 1.85, 3.15, 0.90], [6.20, 1.45, 3.15, 0.90], [6.25, 0, 3.15, 0.90]]);
    for (let i = 0; i <= 4; i++) {
      const z = 4.90 + i * 0.62, w = 1.65 - 0.055 * i * i;
      s.turn(12, FIN.HONEY_WAX, [
        [z, w, -0.35, -0.25], [z + 0.22, w + 0.14, -0.35, -0.25],
        [z + 0.46, w + 0.10, -0.35, -0.25], [z + 0.62, i === 4 ? 0 : w - 0.14, -0.35, -0.25],
      ]);
    }
    s.turn(10, FIN.WARM_GLOW, [[5.50, 0.42, -0.35, -1.78], [6.15, 0.38, -0.35, -1.78], [6.48, 0, -0.35, -1.78]]);
  });

  const winterChalet = build((s) => {
    s.sweep(12, FIN.SLATE, [[-0.25, 4.35], [2.10, 3.95], [3.75, 3.60]], (r, a) => {
      const j = 1 + 0.12 * Math.sin(4 * a);
      return [r[1] * j * Math.cos(a), r[1] * j * 0.88 * Math.sin(a), r[0]];
    });
    s.sweep(12, FIN.SNOW, [[3.65, 3.72], [4.15, 3.45], [4.32, 0]], (r, a) => {
      const d = 1 + 0.10 * Math.cos(5 * a);
      return [r[1] * d * Math.cos(a), r[1] * d * 0.88 * Math.sin(a), r[0]];
    });
    s.addBlock(0, 0.25, 4.18, 1.55, 1.25, 6.25, FIN.BARK);
    s.addBlock(0, -1.02, 4.78, 1.05, 0.08, 5.65, FIN.WARM_GLOW);
    s.addBlock(1.58, 0.25, 4.82, 0.08, 0.68, 5.58, FIN.WARM_GLOW);
    s.addBlock(-1.58, 0.25, 4.82, 0.08, 0.68, 5.58, FIN.WARM_GLOW);
    const rx = 1.92, ry = 1.58, rBase = 6.18, rPeak = 7.75;
    const fl = [-rx, 0.25 - ry, rBase], fr = [rx, 0.25 - ry, rBase];
    const bl = [-rx, 0.25 + ry, rBase], br = [rx, 0.25 + ry, rBase];
    const rl = [-rx, 0.25, rPeak], rr = [rx, 0.25, rPeak];
    s.quad(fl, fr, rr, rl, FIN.SNOW);
    s.quad(br, bl, rl, rr, FIN.SNOW);
    s.tri(bl, fl, rl, FIN.ACCENT, 0, 1, 0.5);
    s.tri(fr, br, rr, FIN.ACCENT, 0, 1, 0.5);
    const tx = -2.45, ty = -0.65;
    s.turn(8, FIN.BARK, [[4.05, 0.28, tx, ty], [5.10, 0.20, tx, ty]]);
    for (let tier = 0; tier <= 2; tier++) {
      const z0 = 4.75 + tier * 0.92, rad = 1.18 - tier * 0.24;
      s.sweep(10, FIN.FOLIAGE, [[z0, 0, tx, ty], [z0 + 0.05, rad, tx, ty], [z0 + 0.72, rad * 0.42, tx, ty]], (r, a) => {
        const tf = 1 + 0.14 * Math.cos(5 * a + tier);
        return [r[2] + r[1] * tf * Math.cos(a), r[3] + r[1] * tf * Math.sin(a), r[0]];
      });
      s.turn(10, FIN.SNOW, [[z0 + 0.28, rad * 0.86, tx, ty], [z0 + 0.88, rad * 0.34, tx, ty], [z0 + 1.18, 0, tx, ty]]);
    }
  });

  const harborLighthouse = build((s) => {
    s.sweep(14, FIN.SLATE, [[-0.25, 4.10], [1.45, 3.55], [2.85, 2.75], [3.25, 0]], (r, a) => {
      const j = 1 + 0.14 * Math.sin(4 * a) + 0.07 * Math.cos(6 * a);
      return [r[1] * j * Math.cos(a), r[1] * j * 0.90 * Math.sin(a), r[0]];
    });
    s.turn(12, FIN.SNOW, [[3.05, 1.38], [4.45, 1.24]]);
    s.turn(12, FIN.ACCENT, [[4.45, 1.24], [5.85, 1.09]]);
    s.turn(12, FIN.SNOW, [[5.85, 1.09], [7.25, 0.95]]);
    s.turn(12, FIN.ACCENT, [[7.25, 0.95], [8.45, 0.84]]);
    s.turn(12, FIN.HONEY_WAX, [[8.40, 1.16], [8.72, 1.16], [8.76, 0.78]]);
    s.turn(12, FIN.WARM_GLOW, [[8.74, 0.76], [9.75, 0.76]]);
    s.turn(12, FIN.ACCENT, [[9.72, 0.98], [10.15, 0.70], [10.58, 0.24], [10.85, 0]]);
  });

  const mapleVistaCrag = build((s) => {
    s.sweep(12, FIN.SLATE, [[-0.25, 4.20], [4.50, 3.30], [9.50, 2.75], [13.50, 2.40]], (r, a) => {
      const j = 1 + 0.14 * Math.sin(3 * a) + 0.08 * Math.cos(5 * a);
      return [r[1] * j * Math.cos(a), r[1] * j * 0.88 * Math.sin(a), r[0]];
    });
    s.sweep(12, FIN.FOLIAGE, [[13.40, 2.55], [13.90, 2.35], [14.20, 0]], (r, a) => [r[1] * Math.cos(a), r[1] * Math.sin(a), r[0]]);
    s.turn(10, FIN.BARK, [[13.80, 0.55], [16.80, 0.28]]);
    const puffs = [[0, 0, 17.6, 2.4, 1.7], [-1.6, 0.8, 16.5, 1.7, 1.3], [1.7, -0.7, 16.8, 1.8, 1.3]];
    puffs.forEach(([cx, cy, cz, rad, h], idx) => {
      s.sweep(12, FIN.ACCENT, [[cz - h * 0.4, 0, cx, cy], [cz, rad, cx, cy], [cz + h * 0.55, rad * 0.65, cx, cy], [cz + h, 0, cx, cy]], (r, a) => {
        const pf = 1 + 0.15 * Math.sin(5 * a + idx);
        return [r[2] + r[1] * pf * Math.cos(a), r[3] + r[1] * pf * Math.sin(a), r[0]];
      });
    });
  });

  // Same profile as GardenMeshes3D.postSocket. MAT_GARDEN selects the
  // enamel and gold per face, independent of the lantern's own paint.
  const postSocket = build(s => {
    const ink = 0.65, gold = 0.75;
    s.turn(12, gold, [[-1.56, 0], [-1.43, 0.29], [-1.30, 0.30]]);
    s.sweep(24, ink, [[-1.30, 0.30], [-1.08, 0.56], [-0.63, 0.92], [-0.37, 1.62]], ([z, r], a) => {
      const radius = r * (1 + 0.065 * Math.sin(8 * a));
      return [radius * Math.cos(a), radius * Math.sin(a), z];
    });
    s.turn(12, gold, [[-0.37, 0.25], [-0.37, 1.80], [-0.24, 1.80]]);
    s.turn(12, ink, [[-0.24, 1.80], [-0.08, 1.64], [-0.08, 0.88], [0.13, 0.78]]);
    s.turn(12, gold, [[0.13, 0.78], [0.23, 0.78], [0.26, 0]]);
  });

  return {
    postSocket,
    atollIsland,
    palmTree,
    coralArch,
    alpinePeak,
    iceBridgeArch,
    canyonMesa,
    volcanoCaldera,
    canopyGiant,
    honeyTerrace,
    winterChalet,
    harborLighthouse,
    mapleVistaCrag,
  };
}

function hashDet(i, salt) {
  let x = (Math.imul(i, 374761393) + Math.imul(salt, 668265263)) | 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return ((x ^ (x >>> 16)) & 0xFFFF) / 65535;
}

// Multiply 4x4 column-major matrices: out = a * b (zero allocation)
function mulMat4(out, a, b) {
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
    out[c * 4]     = a[0] * b0 + a[4] * b1 + a[8]  * b2 + a[12] * b3;
    out[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9]  * b2 + a[13] * b3;
    out[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
}

// Compute VP = uMvp * inv(T * S) for an axis-aligned chasm quad model matrix
function extractVpFromChasmMatrices(outVp, mvp, model) {
  const sx = model[0], sy = model[5], sz = model[10] || 1;
  if (Math.abs(sx) < 1e-4 || Math.abs(sy) < 1e-4) return false;
  const invSx = 1 / sx, invSy = 1 / sy, invSz = 1 / sz;
  const tx = model[12], ty = model[13], tz = model[14];
  for (let r = 0; r < 4; r++) {
    const v0 = mvp[r] * invSx;
    const v1 = mvp[4 + r] * invSy;
    const v2 = mvp[8 + r] * invSz;
    outVp[r]      = v0;
    outVp[4 + r]  = v1;
    outVp[8 + r]  = v2;
    outVp[12 + r] = mvp[12 + r] - (v0 * tx + v1 * ty + v2 * tz);
  }
  return true;
}

function buildTrsZ(out, x, y, z, sx, sy, sz, yawDeg) {
  const rad = (yawDeg * PI) / 180;
  const c = Math.cos(rad), s = Math.sin(rad);
  out[0] = c * sx;  out[1] = s * sx;  out[2] = 0;  out[3] = 0;
  out[4] = -s * sy; out[5] = c * sy;  out[6] = 0;  out[7] = 0;
  out[8] = 0;       out[9] = 0;       out[10] = sz; out[11] = 0;
  out[12] = x;      out[13] = y;      out[14] = z; out[15] = 1;
}

// The bundled WASM predates the sockets and submits unnamed meshes. Match
// SetPieceWorldRenderer3D gate bases by biome, material, vertices and profile.
// Reject other transforms (especially sloped barriers and gameplay pegs).
const GATE_BASES = [
  [28, 1404, 1], [2, 720, 1.18], [17, 120, 1.45],
  [3, 30, 1.25], [3, 720, 1.32], [1, 720, 1.22],
  [1, 720, 1.20], [1, 720, 1.28], [3, 720, 1.05],
];
export function postSocketOffset(biome, material, count, model) {
  if (model[10] < 0.99 || model[8] !== 0 || model[9] !== 0) return null;
  const base = GATE_BASES[biome];
  if (!base) return null;
  let width, lift;
  if (material === base[0] && count === base[1] && model[10] >= 4.19) {
    width = base[2];
    lift = 0;
  } else if (biome === 0 && material === 28 && count === 1632 && model[10] === 1) {
    width = 1;
    lift = 0.28;
  } else if (count === 720 && Math.abs(model[10] - 3.45) < 0.001 && material === base[0]) {
    width = 0.92;
    lift = 0.40;
  } else return null;
  const r2 = width * width;
  return Math.abs(model[0] ** 2 + model[1] ** 2 - r2) < 0.001 &&
    Math.abs(model[4] ** 2 + model[5] ** 2 - r2) < 0.001 ? lift : null;
}

// The old renderer pitches each short wall section and uses its plan length
// along the slope. Undo the foreshortening and make the end faces vertical.
// Post-multiply both transforms by the same correction to preserve projection.
export function straightenWall(model, mvp, outModel, outMvp) {
  const span = Math.hypot(model[0], model[1], model[2]);
  const height = Math.hypot(model[8], model[9], model[10]);
  if (span < 0.2 || model[10] <= 0 || model[6] !== 0) return false;
  // Wood, brass and bamboo from drawRoundedRailsAndPosts only.
  if (Math.min(Math.abs(height - 1.08), Math.abs(height - 1.12), Math.abs(height - 1.04)) > 0.001) return false;
  const cos = model[10] / height;
  const lift = height * model[2] / (span * span);
  if (cos < 0.25) return false;
  outModel.set(model);
  outMvp.set(mvp);
  for (let i = 0; i < 4; i++) {
    outModel[i] /= cos;
    outMvp[i] /= cos;
    outModel[8 + i] = model[8 + i] * cos + model[i] * lift;
    outMvp[8 + i] = mvp[8 + i] * cos + mvp[i] * lift;
  }
  return true;
}

export function createWorldUpgrade(gl) {
  let vaos = null;
  const vpScratch = new Float32Array(16);
  const modelScratch = new Float32Array(16);
  const mvpScratch = new Float32Array(16);
  const scaledChasmModel = new Float32Array(16);
  const scaledChasmMvp = new Float32Array(16);

  function ensureVaos() {
    if (vaos) return vaos;
    const data = buildDioramaMeshData();
    vaos = {};
    for (const [name, floats] of Object.entries(data)) {
      const vao = gl.createVertexArray();
      const vbo = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, floats, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 32, 12);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 32, 24);
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      vaos[name] = { vao, vbo, count: floats.length / 8 };
    }
    return vaos;
  }

  function dispose() {
    if (!vaos) return;
    for (const entry of Object.values(vaos)) {
      gl.deleteVertexArray(entry.vao);
      gl.deleteBuffer(entry.vbo);
    }
    vaos = null;
  }

  function drawChasmAndDioramas(state, mode, first, count) {
    const locs = state.meshLocs;
    const bIdx = Math.max(0, Math.min(8, state.biomeId | 0));
    const pal = BIOME_ABYSS_COLORS[bIdx];

    // 1. Upgrade chasm quad colors & widen span by 1.45x so no quad borders show at extended horizon fade
    const hasVp = extractVpFromChasmMatrices(vpScratch, state.lastMvp, state.lastModel);
    if (locs.uColor) gl.uniform4f(locs.uColor, pal.deep[0], pal.deep[1], pal.deep[2], pal.deep[3]);
    if (locs.uAccent) gl.uniform4f(locs.uAccent, pal.glow[0], pal.glow[1], pal.glow[2], pal.glow[3]);

    const origModel = state.lastModel;
    const origMvp = state.lastMvp;
    if (hasVp) {
      scaledChasmModel.set(origModel);
      scaledChasmModel[0] *= 1.45;
      scaledChasmModel[5] *= 1.45;
      mulMat4(scaledChasmMvp, vpScratch, scaledChasmModel);
      if (locs.uModel) gl.uniformMatrix4fv(locs.uModel, false, scaledChasmModel);
      if (locs.uMvp) gl.uniformMatrix4fv(locs.uMvp, false, scaledChasmMvp);
    }

    gl.drawArrays(mode, first, count);

    // 2. Render 2-band bespoke 3D diorama islands around the course
    const abyssW = Math.abs(origModel[0]);
    const abyssH = Math.abs(origModel[5]);
    if (!hasVp || abyssW < 40 || !locs.uMaterial || !locs.uModel || !locs.uMvp) {
      if (hasVp) {
        if (locs.uModel) gl.uniformMatrix4fv(locs.uModel, false, origModel);
        if (locs.uMvp) gl.uniformMatrix4fv(locs.uMvp, false, origMvp);
      }
      if (locs.uColor) gl.uniform4f(locs.uColor, state.lastColor[0], state.lastColor[1], state.lastColor[2], state.lastColor[3]);
      if (locs.uAccent) gl.uniform4f(locs.uAccent, state.lastAccent[0], state.lastAccent[1], state.lastAccent[2], state.lastAccent[3]);
      return;
    }

    const meshes = ensureVaos();
    const cy = origModel[13];
    const seaZ = origModel[14];
    const camY = state.camPos[1];
    const maxAbsX = Math.max(8, abyssW * 0.5 - 56);
    const spanY = Math.max(24, abyssH - 110);
    const startY = cy + spanY * 0.5;
    const finishY = cy - spanY * 0.5;

    gl.depthMask(true);
    gl.uniform1i(locs.uMaterial, 29);

    const drawPiece = (name, x, y, z, sx, sy, sz, yaw, r = 1, g = 1, b = 1) => {
      const m = meshes[name];
      if (!m) return;
      buildTrsZ(modelScratch, x, y, z, sx, sy, sz, yaw);
      mulMat4(mvpScratch, vpScratch, modelScratch);
      gl.uniformMatrix4fv(locs.uModel, false, modelScratch);
      gl.uniformMatrix4fv(locs.uMvp, false, mvpScratch);
      if (locs.uColor) gl.uniform4f(locs.uColor, r, g, b, 1.0);
      gl.bindVertexArray(m.vao);
      gl.drawArrays(gl.TRIANGLES, 0, m.count);
    };

    const emitBiome = (slot, isVista, x, y, z, s, yaw) => {
      switch (bIdx) {
        case 0: // SUNLIT_MAPLE (derby.wasm draws GardenMeshes3D mid islands; add grand vista peaks!)
          if (isVista) {
            drawPiece('mapleVistaCrag', x, y, z, 1.35 * s, 1.35 * s, 1.40 * s, yaw, 0.98, 0.42, 0.14);
          }
          break;
        case 1: // HONEYCOMB_HIVE
          drawPiece('honeyTerrace', x, y, z, 1.42 * s, 1.42 * s, 1.45 * s, yaw, 1.0, 0.80, 0.24);
          break;
        case 2: // GLACIER_SLIDE
          if (!isVista && slot % 3 === 1) {
            drawPiece('iceBridgeArch', x, y, z, 1.45 * s, 1.45 * s, 1.45 * s, yaw, 0.55, 0.90, 1.0);
          } else {
            drawPiece('alpinePeak', x, y, z, 1.40 * s, 1.40 * s, 1.45 * s, yaw, 0.55, 0.90, 1.0);
          }
          break;
        case 3: // WATERFALL_CANYON
          drawPiece('canyonMesa', x, y, z, 1.45 * s, 1.45 * s, 1.50 * s, yaw * 0.25, 1.0, 1.0, 1.0);
          drawPiece('palmTree', x - 1.6 * s, y + 1.2 * s, z + 11.4 * s, 0.95 * s, 0.95 * s, 0.95 * s, yaw + 60, 1.0, 1.0, 1.0);
          break;
        case 4: // VOLCANO_GAUNTLET
          drawPiece('volcanoCaldera', x, y, z, 1.45 * s, 1.45 * s, 1.55 * s, yaw, 1.0, 0.46, 0.10);
          break;
        case 5: // CHRISTMAS_WORKSHOP
          if (isVista || slot % 2 === 1) {
            drawPiece('alpinePeak', x, y, z, 1.45 * s, 1.45 * s, 1.45 * s, yaw, 0.86, 0.16, 0.22);
          } else {
            drawPiece('winterChalet', x, y, z, 1.38 * s, 1.38 * s, 1.38 * s, yaw * 0.35, 0.86, 0.16, 0.22);
          }
          break;
        case 6: // OCEAN_REEF
          if (!isVista && slot % 3 === 2) {
            drawPiece('coralArch', x, y, z, 1.35 * s, 1.35 * s, 1.35 * s, yaw, 1.0, 0.46, 0.40);
          } else {
            drawPiece('atollIsland', x, y, z, 1.45 * s, 1.45 * s, 1.45 * s, yaw, 1.0, 0.46, 0.40);
            drawPiece('palmTree', x + 0.8 * s, y - 0.3 * s, z + 1.1 * s, 1.35 * s, 1.35 * s, 1.35 * s, yaw, 1.0, 1.0, 1.0);
            drawPiece('palmTree', x - 1.3 * s, y + 0.9 * s, z + 0.9 * s, 1.02 * s, 1.02 * s, 1.02 * s, yaw + 140, 1.0, 1.0, 1.0);
          }
          break;
        case 7: // FOREST_CANOPY
          drawPiece('canopyGiant', x, y, z + 1.5 * s, 1.65 * s, 1.65 * s, 1.65 * s, yaw, 0.26, 0.56, 0.24);
          break;
        case 8: // CARNIVAL_PIER
          drawPiece('harborLighthouse', x, y, z, 1.28 * s, 1.28 * s, 1.28 * s, yaw, 0.88, 0.18, 0.22);
          break;
      }
    };

    // Band 1: Mid-Diorama islands (8.5..17m off outer track envelope)
    let drawnMid = 0, i = 0;
    for (let y = startY + 14; y >= finishY - 36 && drawnMid < 14; y -= 15, i++) {
      if (Math.abs(y - camY) < 160) {
        const side = i % 2 === 0 ? -1 : 1;
        const x = side * (maxAbsX + 8.5 + hashDet(i, 1) * 8.5);
        const s = 1.08 + hashDet(i, 2) * 0.56;
        const yy = y + (hashDet(i, 3) - 0.5) * 7;
        const yaw = hashDet(i, 4) * 360;
        emitBiome(i, false, x, yy, seaZ, s, yaw);
        drawnMid++;
      }
    }

    // Band 2: Grand Horizon Vista landmarks (22..44m off outer track envelope)
    let drawnVista = 0, v = 0;
    for (let vy = startY + 26; vy >= finishY - 48 && drawnVista < 8; vy -= 28, v++) {
      if (Math.abs(vy - camY) < 190) {
        const side = v % 2 === 0 ? 1 : -1;
        const x = side * (maxAbsX + 22 + hashDet(v + 41, 1) * 22);
        const s = 1.75 + hashDet(v + 41, 2) * 0.85;
        const yy = vy + (hashDet(v + 41, 3) - 0.5) * 12;
        const yaw = hashDet(v + 41, 4) * 360;
        emitBiome(v + 41, true, x, yy, seaZ - 0.4, s, yaw);
        drawnVista++;
      }
    }

    // Restore exact GL state & uniforms so derby.wasm's GlStateCache stays 100% synchronized!
    gl.bindVertexArray(state.currentVaoObj);
    gl.depthMask(state.depthMask);
    gl.uniform1i(locs.uMaterial, state.material);
    gl.uniformMatrix4fv(locs.uModel, false, origModel);
    gl.uniformMatrix4fv(locs.uMvp, false, origMvp);
    if (locs.uColor) gl.uniform4f(locs.uColor, state.lastColor[0], state.lastColor[1], state.lastColor[2], state.lastColor[3]);
    if (locs.uAccent) gl.uniform4f(locs.uAccent, state.lastAccent[0], state.lastAccent[1], state.lastAccent[2], state.lastAccent[3]);
  }

  function drawSlopedWall(state, mode, count) {
    const { uModel, uMvp } = state.meshLocs;
    if (!uModel || !uMvp || !straightenWall(state.lastModel, state.lastMvp, modelScratch, mvpScratch)) return false;
    gl.uniformMatrix4fv(uModel, false, modelScratch);
    gl.uniformMatrix4fv(uMvp, false, mvpScratch);
    gl.drawArrays(mode, 0, count);
    gl.uniformMatrix4fv(uModel, false, state.lastModel);
    gl.uniformMatrix4fv(uMvp, false, state.lastMvp);
    return true;
  }

  function drawPostSocket(state, count) {
    const model = state.lastModel;
    const lift = postSocketOffset(state.biomeId, state.material, count, model);
    if (lift === null) return;
    const { uModel, uMvp, uMaterial } = state.meshLocs;
    if (!uModel || !uMvp || !uMaterial) return;
    const mesh = ensureVaos().postSocket;
    // Remove the shaft scale in both transforms and lift the socket back
    // to deck level. Keep the gate yaw and the original camera projection.
    const invWidth = 1 / Math.hypot(model[0], model[1]);
    for (let i = 0; i < 16; i++) {
      const scale = i < 8 ? invWidth : i < 12 ? 1 / model[10] : 1;
      modelScratch[i] = model[i] * scale;
      mvpScratch[i] = state.lastMvp[i] * scale;
      if (i >= 12) {
        modelScratch[i] += modelScratch[i - 4] * lift;
        mvpScratch[i] += mvpScratch[i - 4] * lift;
      }
    }
    gl.uniformMatrix4fv(uModel, false, modelScratch);
    gl.uniformMatrix4fv(uMvp, false, mvpScratch);
    gl.uniform1i(uMaterial, 28);
    gl.bindVertexArray(mesh.vao);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    gl.bindVertexArray(state.currentVaoObj);
    gl.uniform1i(uMaterial, state.material);
    gl.uniformMatrix4fv(uModel, false, model);
    gl.uniformMatrix4fv(uMvp, false, state.lastMvp);
  }

  return { drawChasmAndDioramas, drawSlopedWall, drawPostSocket, dispose };
}
