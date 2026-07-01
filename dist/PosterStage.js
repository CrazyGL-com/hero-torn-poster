import { jsx as _jsx } from "react/jsx-runtime";
import * as React from 'react';
import * as THREE from 'three';
import { useHeroAnimationFrame, useHeroAssetGate } from '@crazygl/core';
/* easeOutBack — Robert Penner / easings.net. Slight overshoot. */
function easeOutBack(t) {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    const tt = t - 1;
    return 1 + c3 * tt * tt * tt + c1 * tt * tt;
}
/* ------------------------------------------------------------------------
   "Fit" sizing helpers.

   bgFitSize:  Given the canvas frame (frameW × frameH) and an image's
               intrinsic aspect ratio, return the bg plane size that FITS
               inside the canvas (preserves aspect, no overscan).

   layerFitSize:  At layerScale = 1, a layer plane fits inside the SAME
               bounding box as the bg-at-scale-1 (i.e. the canvas frame),
               preserving its own intrinsic aspect. The user's layerScale
               multiplier then scales both dimensions uniformly.
   ------------------------------------------------------------------------ */
function bgFitSize(frameW, frameH, imgAspect) {
    // Pick the larger height that still fits within frameW given the aspect.
    const h = Math.min(frameH, frameW / imgAspect);
    const w = h * imgAspect;
    return { w, h };
}
function layerFitSize(frameW, frameH, imgAspect, scale) {
    // At scale=1 the layer fits inside the canvas-frame bounding box.
    const h = Math.min(frameH, frameW / imgAspect);
    const w = h * imgAspect;
    return { w: w * scale, h: h * scale };
}
function refitLayerGeometry(layer, frameW, frameH) {
    if (layer.isBackground) {
        const { w, h } = bgFitSize(frameW, frameH, layer.imgAspect);
        layer.geometry.dispose();
        layer.geometry = new THREE.PlaneGeometry(w, h);
        layer.mesh.geometry = layer.geometry;
        layer.planeW = w;
        layer.planeH = h;
    }
    else {
        const { w, h } = layerFitSize(frameW, frameH, layer.imgAspect, layer.scale);
        layer.geometry.dispose();
        layer.geometry = new THREE.PlaneGeometry(w, h);
        layer.mesh.geometry = layer.geometry;
        layer.planeW = w;
        layer.planeH = h;
    }
}
/* ------------------------------------------------------------------------
   Camera framing constants. Camera sits at z=4, FOV=38°. At z=-2 the world
   plane that fills the screen has a height of:
       h = 2 * tan(fov/2) * (camZ - planeZ) = 2 * tan(19°) * 6 ≈ 4.13
   At overallScale = 1 the background plane is FIT (not covered) inside the
   canvas frame — i.e. the larger of (frameW, frameH * imgAspect) chosen so
   the image fits within both dimensions while preserving its aspect.
   ------------------------------------------------------------------------ */
const CAMERA_FOV = 38;
const CAMERA_Z = 4;
const BG_Z = -2;
export default function LayerStage(props) {
    const { rootRef, size, input, reducedMotion, backgroundImage, layers: layerSpecs, loadDelay, hoverSpread, cameraParallax, overallOffsetX, overallOffsetY, overallScale, overallRotation, } = props;
    const canvasRef = React.useRef(null);
    const rendererRef = React.useRef(null);
    const sceneRef = React.useRef(null);
    const cameraRef = React.useRef(null);
    const groupRef = React.useRef(null);
    const layersRef = React.useRef([]);
    const camXRef = React.useRef(0);
    const camYRef = React.useRef(0);
    const spreadRef = React.useRef(1.0);
    const startMsRef = React.useRef(0);
    // Current canvas frame dimensions in world units, at the background's
    // Z-plane and at overallScale = 1. Recomputed on every resize. These
    // drive both the background "fit" size AND every component layer's
    // "fit within the bg" reference size.
    const frameRef = React.useRef({ frameW: 1, frameH: 1 });
    // Hold the hero "not ready" until every texture (background + component
    // layers) has settled — success or error. These textures feed GL planes
    // the DOM can't see, so the auto <img>/<video> wait won't cover them.
    const [assetReady, setAssetReady] = React.useState(false);
    useHeroAssetGate(assetReady);
    // One-time renderer + scene + camera setup.
    React.useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas)
            return;
        const renderer = new THREE.WebGLRenderer({
            canvas,
            antialias: true,
            alpha: true,
            premultipliedAlpha: false,
            powerPreference: 'high-performance',
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.NoToneMapping;
        renderer.setClearColor(0x000000, 0);
        rendererRef.current = renderer;
        const scene = new THREE.Scene();
        scene.background = null;
        sceneRef.current = scene;
        const camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.1, 50);
        camera.position.set(0, 0, CAMERA_Z);
        camera.lookAt(0, 0, 0);
        cameraRef.current = camera;
        const group = new THREE.Group();
        scene.add(group);
        groupRef.current = group;
        startMsRef.current = performance.now();
        return () => {
            // Dispose all current layer geometries + textures.
            for (const layer of layersRef.current) {
                layer.geometry.dispose();
                layer.material.dispose();
                layer.texture?.dispose();
            }
            layersRef.current = [];
            renderer.dispose();
            rendererRef.current = null;
            sceneRef.current = null;
            cameraRef.current = null;
            groupRef.current = null;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    // Resize. Also recomputes the world-space "frame" (the size of the canvas
    // rectangle projected onto the background Z-plane) and refits the bg + all
    // component layers so their default (scale=1) sizes match the new aspect.
    React.useEffect(() => {
        const renderer = rendererRef.current;
        const camera = cameraRef.current;
        if (!renderer || !camera)
            return;
        const w = Math.max(1, Math.floor(size.width));
        const h = Math.max(1, Math.floor(size.height));
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        // World-space size of the canvas viewport at the background plane.
        const frameH = 2 * Math.tan((CAMERA_FOV * Math.PI) / 180 / 2) * (CAMERA_Z - BG_Z);
        const frameW = frameH * (w / h);
        frameRef.current = { frameW, frameH };
        // Refit any already-built, already-loaded layers to the new frame.
        const layers = layersRef.current;
        for (const layer of layers) {
            if (!layer.loaded || !layer.texture)
                continue;
            refitLayerGeometry(layer, frameW, frameH);
        }
    }, [size.width, size.height]);
    // Build / rebuild the layer stack whenever any image URL or per-layer
    // position changes. We don't depend on x/y/z here because those are
    // applied every frame in the rAF loop — only changes that affect WHICH
    // meshes exist (URL changes, presence/absence) force a rebuild.
    //
    // Texture loads are async. We create the mesh immediately with a 1×1
    // placeholder geometry, mark the layer as not-loaded, and replace the
    // geometry with one sized by the texture's intrinsic aspect ratio once
    // the load resolves. Hidden layers (empty URL) are simply not pushed.
    const layerKey = layerSpecs
        .map((l) => l.url || '')
        .join('|') + '||' + backgroundImage;
    React.useEffect(() => {
        const group = groupRef.current;
        if (!group)
            return;
        // Tear down existing layers.
        for (const layer of layersRef.current) {
            group.remove(layer.mesh);
            layer.geometry.dispose();
            layer.material.dispose();
            layer.texture?.dispose();
        }
        layersRef.current = [];
        const loader = new THREE.TextureLoader();
        loader.setCrossOrigin('anonymous');
        // Gate readiness on ALL textures we're about to request. Count the
        // non-empty URLs up front, then settle the gate once every load has
        // resolved or errored. If there are none, open the gate immediately.
        const urlsToLoad = [
            (backgroundImage || '').trim(),
            ...layerSpecs.map((l) => (l.url || '').trim()),
        ].filter((u) => u).length;
        let pendingLoads = urlsToLoad;
        const settleLoad = () => {
            pendingLoads -= 1;
            if (pendingLoads <= 0)
                setAssetReady(true);
        };
        if (urlsToLoad === 0)
            setAssetReady(true);
        const built = [];
        // Helper: make a textured plane mesh.
        const makePlane = (worldW, worldH, transparent) => {
            const mat = new THREE.MeshBasicMaterial({
                map: null,
                transparent,
                side: THREE.FrontSide,
                depthWrite: !transparent,
                alphaTest: transparent ? 0.01 : 0,
                opacity: 0,
            });
            const geom = new THREE.PlaneGeometry(worldW, worldH);
            const mesh = new THREE.Mesh(geom, mat);
            mesh.visible = false; // until texture resolves
            return { mesh, geom, mat };
        };
        // ── Background plane ──────────────────────────────────────────────
        // Sized to FIT the canvas frame at BG_Z (preserving image aspect,
        // no overscan). Real size is computed once the texture loads. The
        // frame itself is recomputed on every canvas resize.
        {
            const { mesh, geom, mat } = makePlane(1, 1, false);
            const layer = {
                mesh,
                geometry: geom,
                material: mat,
                texture: null,
                restX: 0,
                restY: 0,
                restZ: BG_Z,
                scale: 1,
                planeW: 1,
                planeH: 1,
                delay: 0,
                loaded: false,
                isBackground: true,
                imgAspect: 1,
            };
            built.push(layer);
            group.add(mesh);
            const url = (backgroundImage || '').trim();
            if (url) {
                loader.load(url, (tex) => {
                    tex.colorSpace = THREE.SRGBColorSpace;
                    tex.minFilter = THREE.LinearMipmapLinearFilter;
                    tex.magFilter = THREE.LinearFilter;
                    tex.generateMipmaps = true;
                    tex.anisotropy = 4;
                    tex.needsUpdate = true;
                    mat.map = tex;
                    mat.needsUpdate = true;
                    layer.texture = tex;
                    const img = tex.image;
                    const iw = img?.width ?? 1;
                    const ih = img?.height ?? 1;
                    layer.imgAspect = iw / ih;
                    const { frameW, frameH } = frameRef.current;
                    refitLayerGeometry(layer, frameW, frameH);
                    layer.loaded = true;
                    layer.mesh.visible = true;
                    settleLoad();
                }, undefined, () => {
                    // On error, just leave the placeholder hidden — background
                    // gradient remains visible.
                    settleLoad();
                });
            }
        }
        // ── Component layers ─────────────────────────────────────────────
        for (let i = 0; i < layerSpecs.length; i++) {
            const spec = layerSpecs[i];
            const url = (spec.url || '').trim();
            if (!url)
                continue; // empty image => skip
            const { mesh, geom, mat } = makePlane(1, 1, true);
            const layer = {
                mesh,
                geometry: geom,
                material: mat,
                texture: null,
                restX: spec.x,
                restY: spec.y,
                restZ: spec.z,
                scale: spec.scale,
                planeW: 1,
                planeH: 1,
                // Cascade entrance from back-most to front-most by index.
                delay: loadDelay * (i + 1),
                loaded: false,
                isBackground: false,
                imgAspect: 1,
            };
            built.push(layer);
            group.add(mesh);
            loader.load(url, (tex) => {
                tex.colorSpace = THREE.SRGBColorSpace;
                tex.minFilter = THREE.LinearMipmapLinearFilter;
                tex.magFilter = THREE.LinearFilter;
                tex.generateMipmaps = true;
                tex.anisotropy = 4;
                tex.needsUpdate = true;
                mat.map = tex;
                mat.needsUpdate = true;
                layer.texture = tex;
                const img = tex.image;
                const iw = img?.width ?? 1;
                const ih = img?.height ?? 1;
                layer.imgAspect = iw / ih;
                // At scale=1, the layer fits within the same canvas-frame
                // bounding box as the background (preserving its own aspect).
                // `scale` then multiplies both dimensions.
                const { frameW, frameH } = frameRef.current;
                refitLayerGeometry(layer, frameW, frameH);
                layer.loaded = true;
                layer.mesh.visible = true;
                settleLoad();
            }, undefined, () => {
                // Texture failed to load — leave hidden silently.
                settleLoad();
            });
        }
        // Initial entrance pose for everything we just built. Each layer
        // starts farther out in +Z, lifted upward; updateLayerTransform()
        // in the rAF loop animates this to rest.
        for (const layer of built) {
            layer.mesh.position.set(layer.restX, layer.restY + 0.5, layer.restZ + 4.5);
        }
        layersRef.current = built;
        startMsRef.current = performance.now();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [layerKey, loadDelay]);
    // Per-layer position / scale updates that DON'T require rebuilding the
    // mesh. The rAF loop reads restX/Y/Z and scale every frame, so we just
    // mutate them in place. We depend on a stringified key rather than the
    // `layerSpecs` array identity (which is a fresh literal each render).
    const transformKey = layerSpecs
        .map((l) => `${l.url ? '1' : '0'}:${l.x},${l.y},${l.z},${l.scale}`)
        .join('|');
    React.useEffect(() => {
        const layers = layersRef.current;
        if (layers.length === 0)
            return;
        // layers[0] is always the background. The rest map 1:1 to non-empty
        // entries from layerSpecs in order.
        let li = 1;
        for (const spec of layerSpecs) {
            const url = (spec.url || '').trim();
            if (!url)
                continue;
            const layer = layers[li++];
            if (!layer)
                break;
            layer.restX = spec.x;
            layer.restY = spec.y;
            layer.restZ = spec.z;
            // Scale change: if the texture has loaded, recompute geometry so
            // the layer fits inside the canvas frame at the new scale (and at
            // the texture's intrinsic aspect ratio).
            if (layer.scale !== spec.scale) {
                layer.scale = spec.scale;
                if (layer.loaded && layer.texture) {
                    const { frameW, frameH } = frameRef.current;
                    refitLayerGeometry(layer, frameW, frameH);
                }
            }
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [transformKey]);
    useHeroAnimationFrame(rootRef, ({ delta }) => {
        const renderer = rendererRef.current;
        const scene = sceneRef.current;
        const camera = cameraRef.current;
        const group = groupRef.current;
        if (!renderer || !scene || !camera || !group)
            return;
        // ── Overall set transform ───────────────────────────────────────
        // Apply the user's overall position / scale / rotation to the
        // group that wraps EVERY plane (background + component layers).
        // This composes on top of the camera parallax (which is applied
        // to the camera, not the group) and the per-layer transforms
        // (which are local to this group).
        group.position.set(overallOffsetX, overallOffsetY, 0);
        group.scale.set(overallScale, overallScale, overallScale);
        group.rotation.z = (overallRotation * Math.PI) / 180;
        const layers = layersRef.current;
        if (layers.length === 0) {
            renderer.render(scene, camera);
            return;
        }
        // ── Entrance progress ───────────────────────────────────────────
        const elapsed = (performance.now() - startMsRef.current) / 1000;
        const DUR = 0.9; // seconds per layer entrance
        // ── Hover spread lerp ───────────────────────────────────────────
        const targetSpread = input?.active && !reducedMotion ? hoverSpread : 1.0;
        const sk = 1 - Math.exp(-Math.max(0.001, delta) / 0.22);
        spreadRef.current += (targetSpread - spreadRef.current) * sk;
        // ── Camera parallax lerp ────────────────────────────────────────
        const px = (input?.x ?? 0.5) * 2 - 1;
        const py = (input?.y ?? 0.5) * 2 - 1;
        const targetCamX = px * 0.3 * cameraParallax;
        const targetCamY = -py * 0.15 * cameraParallax;
        const ck = 1 - Math.exp(-Math.max(0.001, delta) / 0.18);
        camXRef.current += (targetCamX - camXRef.current) * ck;
        camYRef.current += (targetCamY - camYRef.current) * ck;
        camera.position.set(camXRef.current, camYRef.current, CAMERA_Z);
        camera.lookAt(0, 0, 0);
        // ── Per-layer transform ─────────────────────────────────────────
        for (let i = 0; i < layers.length; i++) {
            const layer = layers[i];
            // Skip hidden layers (texture not yet loaded or load failed).
            if (!layer.mesh.visible)
                continue;
            let t = 1;
            if (!reducedMotion) {
                const u = (elapsed - layer.delay) / DUR;
                t = Math.max(0, Math.min(1, u));
                t = easeOutBack(t);
            }
            // Spread only affects component layers, not the background.
            const spreadNow = layer.isBackground
                ? 1
                : 1.0 + (spreadRef.current - 1.0) * Math.min(1, t);
            const restZScaled = layer.restZ * spreadNow;
            const x = layer.restX;
            const y = layer.restY + (1 - t) * 0.5;
            const z = restZScaled + (1 - t) * 4.5;
            layer.mesh.position.set(x, y, z);
            // Fade-in alpha.
            layer.material.opacity = Math.max(0, Math.min(1, t * 1.4));
        }
        renderer.render(scene, camera);
    });
    return (_jsx("canvas", { ref: canvasRef, className: "crazygl-tl-canvas", "aria-hidden": "true" }));
}
