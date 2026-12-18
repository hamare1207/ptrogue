import { GameObjects, Scene } from 'phaser';
import { PALETTE, PALETTE_HEX, makeTextStyle } from '../theme';

export interface IPixelToggleOptions
{
    x: number;
    y: number;
    label: string;
    initialValue?: boolean;
    scale?: number;
    onChange?: (value: boolean) => void;
}

/**
 * toggle-base（左半分）を左右反転して繋げたピル型ベースと
 * toggle-switch を組み合わせたトグルスイッチ。
 */
export class PixelToggle extends GameObjects.Container
{
    private value: boolean;
    private readonly scaleFactor: number;
    private readonly toggleCenterX = 68;
    private readonly baseLeft: GameObjects.Image;
    private readonly baseRight: GameObjects.Image;
    private readonly knob: GameObjects.Image;

    constructor (scene: Scene, options: IPixelToggleOptions)
    {
        super(scene, options.x, options.y);
        this.value = options.initialValue ?? false;
        this.scaleFactor = options.scale ?? 5;

        const label = scene.add.text(-110, 0, options.label, makeTextStyle(18, PALETTE_HEX.white, { bold: true }))
            .setOrigin(0, 0.5);

        // toggle-base は左半分のみ描かれているため、右半分を flipX で反転接続する
        this.baseLeft = scene.add.image(this.toggleCenterX, 0, 'toggle-base')
            .setOrigin(1, 0.5)
            .setScale(this.scaleFactor);

        this.baseRight = scene.add.image(this.toggleCenterX, 0, 'toggle-base')
            .setOrigin(0, 0.5)
            .setFlipX(true)
            .setScale(this.scaleFactor);

        this.knob = scene.add.image(this.toggleCenterX, 0, 'toggle-switch')
            .setOrigin(0.5, 0.5)
            .setScale(this.scaleFactor);

        const hitArea = scene.add.rectangle(
            this.toggleCenterX,
            0,
            16 * this.scaleFactor,
            8 * this.scaleFactor,
            0x000000,
            0
        ).setInteractive({ useHandCursor: true });

        hitArea.on('pointerup', () =>
        {
            this.value = !this.value;
            this.syncVisual();
            options.onChange?.(this.value);
        });

        this.syncVisual();
        this.add([label, this.baseLeft, this.baseRight, this.knob, hitArea]);
        scene.add.existing(this);
    }

    private syncVisual (): void
    {
        // toggle-switch の丸は 8x8 画像内で右寄り (+2px) にあるため、
        // 丸の中心が中央から ±2px になるよう位置を補正する
        this.knob.x = this.value
            ? this.toggleCenterX
            : this.toggleCenterX - 4 * this.scaleFactor;

        if (this.value)
        {
            this.knob.setTint(PALETTE.white);
            this.baseLeft.setTint(PALETTE.mid);
            this.baseRight.setTint(PALETTE.mid);
        }
        else
        {
            this.knob.setTint(PALETTE.lightMid);
            this.baseLeft.clearTint();
            this.baseRight.clearTint();
        }
    }
}
