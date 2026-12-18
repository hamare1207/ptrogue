import { GameObjects, Scene } from 'phaser';

export interface IPixelFrameOptions
{
    x?: number;
    y?: number;
    width: number;
    height: number;
    tileScale?: number;
    tint?: number;
}

interface ICornerSpec
{
    xSign: -1 | 1;
    ySign: -1 | 1;
    flipX: boolean;
    flipY: boolean;
}

const CORNERS: readonly ICornerSpec[] = [
    { xSign: -1, ySign: -1, flipX: false, flipY: false },
    { xSign: 1, ySign: -1, flipX: true, flipY: false },
    { xSign: -1, ySign: 1, flipX: false, flipY: true },
    { xSign: 1, ySign: 1, flipX: true, flipY: true }
];

/**
 * 8x8 の button-kado / button-line / button-center を切り貼りした 9-slice パネル。
 */
export class PixelFrame extends GameObjects.Container
{
    private readonly parts: GameObjects.Image[] = [];

    constructor (scene: Scene, options: IPixelFrameOptions)
    {
        super(scene, options.x ?? 0, options.y ?? 0);

        const tileSize = 8 * (options.tileScale ?? 3);
        const width = Math.max(options.width, tileSize * 2);
        const height = Math.max(options.height, tileSize * 2);
        const innerW = Math.max(0, width - tileSize * 2);
        const innerH = Math.max(0, height - tileSize * 2);

        this.buildCenter(innerW, innerH);
        this.buildHorizontalEdges(width, height, tileSize, innerW);
        this.buildVerticalEdges(width, tileSize, innerH);
        this.buildCorners(width, height, tileSize);

        if (options.tint !== undefined)
        {
            this.setFrameTint(options.tint);
        }

        scene.add.existing(this);
    }

    public setFrameTint (tint?: number): void
    {
        for (const part of this.parts)
        {
            if (tint === undefined || tint === 0xffffff)
            {
                part.clearTint();
            }
            else
            {
                part.setTint(tint);
            }
        }
    }

    private addPart (image: GameObjects.Image): void
    {
        this.parts.push(image);
        this.add(image);
    }

    private buildCenter (innerW: number, innerH: number): void
    {
        if (innerW <= 0 || innerH <= 0)
        {
            return;
        }

        this.addPart(
            this.scene.add.image(0, 0, 'button-center')
                .setOrigin(0.5, 0.5)
                .setDisplaySize(innerW, innerH)
        );
    }

    private buildHorizontalEdges (
        width: number,
        height: number,
        tileSize: number,
        innerW: number
    ): void
    {
        if (innerW <= 0)
        {
            return;
        }

        const left = -width / 2 + tileSize;
        this.addPart(
            this.scene.add.image(left, -height / 2, 'button-line')
                .setOrigin(0, 0)
                .setDisplaySize(innerW, tileSize)
        );
        this.addPart(
            this.scene.add.image(left, height / 2 - tileSize, 'button-line')
                .setOrigin(0, 0)
                .setFlipY(true)
                .setDisplaySize(innerW, tileSize)
        );
    }

    private buildVerticalEdges (
        width: number,
        tileSize: number,
        innerH: number
    ): void
    {
        if (innerH <= 0)
        {
            return;
        }

        this.addPart(
            this.scene.add.image(-width / 2 + tileSize / 2, 0, 'button-line')
                .setOrigin(0.5, 0.5)
                .setRotation(-Math.PI / 2)
                .setDisplaySize(innerH, tileSize)
        );
        this.addPart(
            this.scene.add.image(width / 2 - tileSize / 2, 0, 'button-line')
                .setOrigin(0.5, 0.5)
                .setRotation(Math.PI / 2)
                .setDisplaySize(innerH, tileSize)
        );
    }

    private buildCorners (width: number, height: number, tileSize: number): void
    {
        for (const corner of CORNERS)
        {
            const x = corner.xSign < 0 ? -width / 2 : width / 2 - tileSize;
            const y = corner.ySign < 0 ? -height / 2 : height / 2 - tileSize;

            this.addPart(
                this.scene.add.image(x, y, 'button-kado')
                    .setOrigin(0, 0)
                    .setFlipX(corner.flipX)
                    .setFlipY(corner.flipY)
                    .setDisplaySize(tileSize, tileSize)
            );
        }
    }
}
