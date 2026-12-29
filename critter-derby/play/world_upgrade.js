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
    float band = smoothstep(yBandTop - 0.08, yBandTop + 0.05, uv.y)
               * (1.0 - smoothstep(yBandBot - 0.06, yBandBot + 0.08, uv.y));
    if (band < 0.004) return sky;
    vec2 q = vec2(uv.x * 4.6 + drift, (uv.y - yBandTop) * 8.4);
    float base = skyFbm(q);
    float billow = skyFbm(q * 1.9 + vec2(2.3, -1.1));
    float density = smoothstep(0.45, 0.72, base * 0.72 + billow * 0.34) * band;
    if (density < 0.005) return sky;
    vec2 toSun = normalize(sunPos - uv + vec2(0.0001));
    float litSample = skyFbm(q + toSun * vec2(0.18, 0.34));
    float topLight = clamp(0.58 + (base - litSample) * 2.6 + (1.0 - (uv.y - yBandTop) / max(yBandBot - yBandTop, 0.05)) * 0.36, 0.0, 1.0);
    float sunRim = exp(-length((uv - sunPos) * vec2(1.0, 1.6)) * 3.2) * 0.28;
    vec3 cCol = mix(shadowCol, litCol, smoothstep(0.16, 0.84, topLight)) + vec3(1.0, 0.96, 0.84) * sunRim;
    return mix(sky, cCol, density * strength);
}

float hexRim(vec2 p) {
    p = abs(p);
    float d = max(dot(p, normalize(vec2(1.0, 1.732))), p.x);
    return smoothstep(0.42, 0.48, d) * (1.0 - smoothstep(0.49, 0.52, d));
}

void main() {
    float y = vUv.y;
    vec3 col = vec3(0.18, 0.60, 0.95);

    if (uBiomeId == 0) {
        col = mix(vec3(0.10, 0.42, 0.82), vec3(0.56, 0.80, 0.96), smoothstep(0.0, 0.24, y));
        col = mix(col, vec3(1.00, 0.82, 0.54), smoothstep(0.18, 0.50, y));
        vec2 sunPos = vec2(0.75, 0.22);
        vec2 toSun = (vUv - sunPos) * vec2(1.0, 1.95);
        float radius = length(toSun);
        col += vec3(0.44, 0.24, 0.06) * exp(-7.2 * radius);
        col = mix(col, vec3(1.00, 0.98, 0.80), 1.0 - smoothstep(0.060, 0.067, radius));
        col = applyCumulusBank(
            col, vUv, 0.04, 0.36, uTime * 0.012 + uScroll * 0.18, sunPos,
            vec3(1.00, 0.97, 0.88), vec3(0.76, 0.66, 0.72), 0.82
        );
        for (int layer = 0; layer < 3; layer++) {
            float k = float(layer);
            float x = vUv.x * (5.6 + k * 1.1) + k * 9.3 + uScroll * (0.38 + k * 0.26);
            float h = 0.295 + k * 0.088 + 0.052 * sin(x) + 0.028 * cos(x * 2.64)
                    + 0.008 * sin(x * 9.2) + 0.003 * cos(x * 19.2);
            vec3 ridge = mix(vec3(0.40, 0.44, 0.62), vec3(0.14, 0.34, 0.38), k * 0.48);
            vec3 mapleWarm = mix(vec3(0.92, 0.46, 0.20), vec3(0.96, 0.72, 0.34), 0.5 + 0.5 * sin(x * 2.3));
            ridge = mix(ridge, mapleWarm, smoothstep(0.0, 0.04, y - h) * (0.28 + 0.12 * k));
            ridge = mix(ridge, vec3(0.94, 0.80, 0.60), smoothstep(h, h + 0.18, y) * 0.62);
            col = mix(col, ridge, smoothstep(h - 0.0025, h + 0.0025, y));
        }
    } else if (uBiomeId == 1) {
        col = mix(vec3(0.84, 0.44, 0.08), vec3(1.00, 0.86, 0.42), smoothstep(0.0, 0.52, y));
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
            float ridge = 0.24 + k * 0.095 + tooth * 0.28 + sin(x * 12.0) * 0.026
                        + cos(x * 25.0) * 0.011 + sin(x * 57.0) * 0.004;
            float below = y - ridge;
            float fold = smoothstep(-0.015, 0.015, slope - below * 0.48 + sin(x * 27.0) * 0.025);
            float cap = 1.0 - smoothstep(0.055, 0.075, below + sin(44.0 * x) * 0.016 + tooth * 0.058);
            vec3 rock = mix(vec3(0.16, 0.30, 0.56), vec3(0.36, 0.58, 0.80), fold);
            vec3 snow = mix(vec3(0.70, 0.86, 1.00), vec3(0.98, 0.99, 1.00), fold);
            vec3 peak = mix(rock, snow, cap);
            peak = mix(peak, vec3(0.64, 0.84, 0.96), smoothstep(0.02, 0.24, below) * 0.65);
            col = mix(col, peak, smoothstep(-0.002, 0.002, below) * (0.78 + 0.10 * k));
        }
    } else if (uBiomeId == 3) {
        col = mix(vec3(0.08, 0.52, 0.90), vec3(0.42, 0.86, 0.98), smoothstep(0.0, 0.52, y));
        col = mix(col, vec3(0.78, 0.98, 0.98), smoothstep(0.52, 1.0, y));
        col = applyCumulusBank(
            col, vUv, 0.02, 0.32, uTime * 0.014 + uScroll * 0.14, vec2(0.52, 0.08),
            vec3(1.00, 0.99, 0.96), vec3(0.62, 0.82, 0.92), 0.85
        );
        float rbDist = length((vUv - vec2(0.5, 0.62)) * vec2(1.0, 1.35));
        float rbBand = smoothstep(0.36, 0.41, rbDist) * (1.0 - smoothstep(0.46, 0.51, rbDist));
        vec3 rbCol = 0.5 + 0.5 * cos(6.283 * ((rbDist - 0.36) * 7.0 + vec3(0.0, 0.33, 0.67)));
        col += rbCol * rbBand * 0.30 * (1.0 - smoothstep(0.58, 0.88, y));
        float cliffTop = 0.34 - abs(vUv.x - 0.5) * 0.24 + sin(vUv.x * 16.0 + uScroll * 0.4) * 0.026;
        if (y > cliffTop) {
            float mossLip = 1.0 - smoothstep(0.0, 0.045, y - cliffTop);
            vec3 cliff = mix(vec3(0.42, 0.34, 0.24), vec3(0.26, 0.50, 0.34), 0.5 + 0.5 * sin(vUv.x * 22.0 + y * 14.0));
            cliff = mix(cliff, vec3(0.20, 0.62, 0.28), mossLip * 0.85);
            float wf1 = smoothstep(0.038, 0.008, abs(vUv.x - 0.22));
            float wf2 = smoothstep(0.032, 0.008, abs(vUv.x - 0.78));
            float wf3 = smoothstep(0.022, 0.006, abs(vUv.x - 0.62));
            float fallMask = max(max(wf1, wf2), wf3);
            float fallFoam = 0.72 + 0.28 * sin(y * 54.0 - uTime * 11.5);
            cliff = mix(cliff, vec3(0.90, 0.99, 1.00) * fallFoam, fallMask * 0.95);
            col = mix(col, cliff, smoothstep(cliffTop - 0.004, cliffTop + 0.004, y) * 0.92);
        }
        col = mix(col, vec3(0.84, 0.99, 1.00), smoothstep(0.64, 1.0, y) * 0.38);
    } else if (uBiomeId == 4) {
        col = mix(vec3(0.09, 0.03, 0.06), vec3(0.46, 0.11, 0.09), smoothstep(0.0, 0.44, y));
        col = mix(col, vec3(0.98, 0.44, 0.10), smoothstep(0.42, 0.96, y));
        col = applyCumulusBank(
            col, vUv, 0.05, 0.38, uTime * 0.015, vec2(0.50, 0.85),
            vec3(0.96, 0.46, 0.14), vec3(0.18, 0.08, 0.10), 0.78
        );
        float craterGlow = smoothstep(0.75, 0.0, length(vUv - vec2(0.5, 0.78)));
        col += vec3(1.0, 0.58, 0.12) * craterGlow * 0.42;
        float volcY = 0.42 - abs(fract(vUv.x * 2.1 + 0.12) - 0.5) * 0.28
            - sin(vUv.x * 16.0) * 0.02 + uScroll * 0.04;
        if (y > volcY) {
            vec3 basalt = vec3(0.13, 0.07, 0.08);
            float lavaStream = smoothstep(0.036, 0.005, abs(sin(vUv.x * 13.2 + sin(y * 9.0) * 0.5)));
            float pulse = 0.78 + 0.22 * sin(uTime * 3.5 + y * 10.0);
            vec3 volcCol = mix(basalt, vec3(1.00, 0.56, 0.08) * pulse, lavaStream * 0.92);
            col = mix(col, volcCol, 0.94);
        }
        vec2 embUv = vec2(vUv.x * 16.0 + sin(y * 6.0 + uTime) * 0.35, (y + uTime * 0.09) * 20.0);
        vec2 embCell = floor(embUv);
        vec2 embLoc = fract(embUv) - 0.5;
        if (hash21(embCell) > 0.74) {
            float spark = smoothstep(0.16, 0.02, length(embLoc));
            col += vec3(1.0, 0.70, 0.18) * spark * 0.85;
        }
    } else if (uBiomeId == 5) {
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
        col += xAurCol * xAur * 0.40;
        float snowHill = 0.46 - abs(fract(vUv.x * 2.2 + 0.3) - 0.5) * 0.22 - sin(vUv.x * 11.0) * 0.02;
        if (y > snowHill) {
            vec3 hill = mix(vec3(0.86, 0.94, 1.00), vec3(0.22, 0.36, 0.60), smoothstep(snowHill, snowHill + 0.16, y));
            float winDot = step(0.82, hash21(floor(vec2(vUv.x * 38.0, y * 44.0)))) * smoothstep(snowHill + 0.08, snowHill + 0.14, y);
            hill += vec3(1.00, 0.82, 0.36) * winDot * 0.85;
            col = mix(col, hill, 0.86);
        }
    } else if (uBiomeId == 6) {
        col = mix(vec3(0.05, 0.44, 0.86), vec3(0.24, 0.78, 0.98), smoothstep(0.0, 0.46, y));
        col = mix(col, vec3(0.56, 0.94, 0.98), smoothstep(0.46, 0.88, y));
        vec2 sunPos = vec2(0.76, 0.14);
        float sunOrb = smoothstep(0.72, 0.0, length((vUv - sunPos) * vec2(1.0, 1.6)));
        col += vec3(1.00, 0.98, 0.84) * sunOrb * 0.36;
        col = applyCumulusBank(
            col, vUv, 0.04, 0.38, uTime * 0.015 + uScroll * 0.14, sunPos,
            vec3(1.00, 0.99, 0.95), vec3(0.62, 0.80, 0.94), 0.90
        );
        float horizonY = 0.48 + uScroll * 0.03;
        float isleH = horizonY - max(0.0, 0.075 - abs(fract(vUv.x * 1.9 + 0.18) - 0.5) * 0.26)
                    - max(0.0, 0.032 * sin(vUv.x * 14.0));
        if (y > isleH && y < horizonY + 0.02) {
            vec3 isleCol = mix(vec3(0.10, 0.52, 0.50), vec3(0.22, 0.68, 0.44), smoothstep(isleH, horizonY, y));
            col = mix(col, isleCol, 0.84);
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
        col = mix(vec3(0.03, 0.09, 0.24), vec3(0.09, 0.24, 0.48), smoothstep(0.0, 0.46, y));
        col = mix(col, vec3(0.90, 0.50, 0.24), smoothstep(0.40, 0.68, y));
        col = mix(col, vec3(0.09, 0.24, 0.46), smoothstep(0.65, 1.0, y));
        vec2 stCell = floor(vUv * vec2(34.0, 44.0));
        vec2 stLoc = fract(vUv * vec2(34.0, 44.0)) - 0.5;
        float stRnd = hash21(stCell);
        if (stRnd > 0.78 && y < 0.46) {
            float tw = 0.55 + 0.45 * sin(uTime * 3.2 + stRnd * 40.0);
            col += vec3(0.94, 0.94, 1.0) * smoothstep(0.14, 0.01, length(stLoc)) * tw * 0.86;
        }
        float aspectK = abs(dFdy(vUv.y)) / max(abs(dFdx(vUv.x)), 1e-6);
        vec2 aspectV = vec2(1.0, 1.0 / max(aspectK, 1e-3));
        vec2 moonC = vec2(0.80, 0.17);
        vec2 moonP = (vUv - moonC) * aspectV;
        float moonD = length(moonP);
        col += vec3(1.00, 0.90, 0.68) * smoothstep(0.32, 0.0, moonD) * 0.34;
        float moonDisc = smoothstep(0.070, 0.064, moonD);
        float crater = smoothstep(0.022, 0.0, length(moonP - vec2(-0.018, -0.012))) * 0.08
            + smoothstep(0.014, 0.0, length(moonP - vec2(0.022, 0.018))) * 0.07
            + smoothstep(0.010, 0.0, length(moonP - vec2(0.010, -0.034))) * 0.06;
        vec3 moonCol = mix(vec3(1.00, 0.97, 0.88), vec3(0.90, 0.88, 0.82), smoothstep(0.0, 0.07, moonP.x + moonP.y));
        col = mix(col, moonCol - crater, moonDisc);
        float horizon = 0.56 + uScroll * 0.04;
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
        vec2 fw = (vUv - vec2(0.24, ground - 0.085 * aspectK)) * aspectV;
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
        float ring = abs(length((vUv - fc) * aspectV) - age * 0.11);
        float sparks = step(0.55, fract(atan(vUv.y - fc.y, vUv.x - fc.x) * 2.6));
        vec3 fwCol = 0.55 + 0.45 * cos(6.283 * (hash21(vec2(cyc, 1.3)) + vec3(0.0, 0.33, 0.67)));
        col += fwCol * smoothstep(0.010, 0.0, ring) * sparks * (1.0 - age) * 0.92;
    } else {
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
            float canopy = 0.42 + k * 0.10 - abs(fract(cx) - 0.5) * 0.16 - sin(cx * 6.5) * 0.025;
            vec3 treeCol = mix(vec3(0.10, 0.40, 0.24), vec3(0.18, 0.56, 0.26), k * 0.65);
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

    col = mix(col, uFogColor, smoothstep(0.36, 0.82, y) * uFogMix);
    fragColor = vec4(col, 1.0);
}
`;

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

export function upgradeShaderSource(src) {
  if (typeof src !== 'string') return src;
  // 1. Replace SKY_FRAG
  if (src.includes('uniform float uFogMix') && src.includes('uniform float uScroll')) {
    return UPGRADED_SKY_FRAG;
  }
  // 2. Patch MESH_FRAG MAT_ABYSS_CHASM (12) and inject MAT_DIORAMA_WORLD (29)
  if (src.includes('void shadeSurface()') && src.includes('if (uMaterial == 12)')) {
    const startIdx = src.indexOf('if (uMaterial == 12)');
    const nextIdx = src.indexOf('if (uMaterial == 13)', startIdx);
    if (startIdx >= 0 && nextIdx > startIdx) {
      return src.slice(0, startIdx) + UPGRADED_MAT12_BLOCK + '\n\n' + src.slice(nextIdx);
    }
  }
  return src;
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

  return {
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

  return { drawChasmAndDioramas, dispose };
}
