import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import * as React from 'react';
import CrazyGLWrapper, { useContent, useHeroReady, } from '@crazygl/core';
import metadata from './metadata.json';
import './style.css';
const PosterStage = React.lazy(() => import('./PosterStage'));
function TornPosterHero(props) {
    const { size, input, seed, reducedMotion, rootRef, backgroundImage = 'https://crazygl.com/samples/texture3.avif', layer1Image = 'https://crazygl.com/samples/nature4.avif', layer1X = -1.85, layer1Y = -0.8, layer1Scale = 0.82, layer1Z = 0.4, layer2Image = 'https://crazygl.com/samples/nature2.avif', layer2X = -1.45, layer2Y = 0.7, layer2Scale = 0.44, layer2Z = -0.3, layer3Image = 'https://crazygl.com/samples/nature5.avif', layer3X = 0.58, layer3Y = -0.1, layer3Scale = 0.3, layer3Z = 1.45, layer4Image = 'https://crazygl.com/samples/nature5.avif', layer4X = 0.66, layer4Y = 0.28, layer4Scale = 0.22, layer4Z = 0.95, layer5Image = '', layer5X = -0.82, layer5Y = -0.28, layer5Scale = 0.24, layer5Z = 1.05, loadDelay = 0.09, hoverSpread = 1.7, cameraParallax = 1.15, overallOffsetX = 1.65, overallOffsetY = 0.0, overallScale = 0.6, overallRotation = -10, contentAlign = 'start', paddingX = 64, paddingY = 48, } = props;
    const content = useContent(props);
    const [mounted, setMounted] = React.useState(false);
    React.useEffect(() => setMounted(true), []);
    useHeroReady(props);
    const align = contentAlign === 'end'
        ? { justifyContent: 'flex-end', textAlign: 'right' }
        : contentAlign === 'center'
            ? { justifyContent: 'center', textAlign: 'center' }
            : { justifyContent: 'flex-start', textAlign: 'left' };
    // Neutral CSS background so the stage isn't a white flash before the
    // canvas mounts (or under reduced motion / SSR). The background plane
    // then renders over this once the texture loads.
    const bgGradient = 'linear-gradient(180deg, #161312 0%, #090706 100%)';
    return (_jsxs(_Fragment, { children: [_jsx("crazygl-stage", { style: {
                    position: 'absolute',
                    inset: 0,
                    zIndex: 0,
                    overflow: 'hidden',
                    background: bgGradient,
                }, children: mounted ? (_jsx(React.Suspense, { fallback: null, children: _jsx(PosterStage, { rootRef: rootRef, size: size, input: input, seed: seed, reducedMotion: reducedMotion, backgroundImage: backgroundImage, layers: [
                            { url: layer1Image, x: layer1X, y: layer1Y, z: layer1Z, scale: layer1Scale },
                            { url: layer2Image, x: layer2X, y: layer2Y, z: layer2Z, scale: layer2Scale },
                            { url: layer3Image, x: layer3X, y: layer3Y, z: layer3Z, scale: layer3Scale },
                            { url: layer4Image, x: layer4X, y: layer4Y, z: layer4Z, scale: layer4Scale },
                            { url: layer5Image, x: layer5X, y: layer5Y, z: layer5Z, scale: layer5Scale },
                        ], loadDelay: loadDelay, hoverSpread: hoverSpread, cameraParallax: cameraParallax, overallOffsetX: overallOffsetX, overallOffsetY: overallOffsetY, overallScale: overallScale, overallRotation: overallRotation }) })) : null }), _jsx("crazygl-content", { style: {
                    position: 'absolute',
                    inset: 0,
                    display: 'flex',
                    alignItems: 'center',
                    zIndex: 1,
                    pointerEvents: 'none',
                    padding: `${paddingY}px ${paddingX}px`,
                    ...align,
                }, children: _jsx("div", { className: "crazygl-tl-content", children: content.node }) })] }));
}
export { metadata };
export default function TornPoster(props) {
    return _jsx(CrazyGLWrapper, { hero: TornPosterHero, metadata: metadata, ...props });
}
