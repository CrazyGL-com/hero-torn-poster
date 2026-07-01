import * as React from 'react';
export type LayerSpec = {
    url: string;
    x: number;
    y: number;
    z: number;
    scale: number;
};
interface StageProps {
    rootRef: React.RefObject<HTMLElement | null>;
    size: {
        width: number;
        height: number;
        dpr: number;
    };
    input: {
        x: number;
        y: number;
        active: boolean;
    };
    seed: number;
    reducedMotion: boolean;
    backgroundImage: string;
    layers: LayerSpec[];
    loadDelay: number;
    hoverSpread: number;
    cameraParallax: number;
    overallOffsetX: number;
    overallOffsetY: number;
    overallScale: number;
    overallRotation: number;
}
export default function LayerStage(props: StageProps): import("react/jsx-runtime").JSX.Element;
export {};
