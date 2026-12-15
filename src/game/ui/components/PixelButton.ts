import { GameObjects, Scene } from 'phaser';
import { PALETTE, PALETTE_HEX, makeTextStyle } from '../theme';
import { PixelFrame } from './PixelFrame';

export interface IPixelButtonOptions
{
    x: number;
    y: number;
    width: number;
    height: number;
    label: string;
    iconKey?: string;
    iconScale?: number;
    tileScale?: number;
    fontSize?: number;
    tint?: number;
    hoverTint?: number;
    textColor?: string;
    onClick: () => void;
}

/**
 * PixelFrame にアイコン・ラベル・ホバー/押下インタラクションを組み合わせたボタン。
 */
export class PixelButton extends GameObjects.Container
{
    constructor (scene: Scene, options: IPixelButtonOptions)
    {
        super(scene, options.x, options.y);

        const baseTint = options.tint ?? 0xffffff;
        const hoverTint = options.hoverTint ?? PALETTE.light;

        const frame = new PixelFrame(scene, {
            width: options.width,
            height: options.height,
            tileScale: options.tileScale ?? 3,
            tint: baseTint
        });
        this.add(frame);

        this.buildContent(options);
        this.bindInteraction(frame, options, baseTint, hoverTint);

        scene.add.existing(this);
    }

    private buildContent (options: IPixelButtonOptions): void
    {
        const fontSize = options.fontSize ?? 18;
        const textColor = options.textColor ?? PALETTE_HEX.darkest;
        const style = makeTextStyle(fontSize, textColor, { bold: true });

        if (!options.iconKey)
        {
            const text = this.scene.add.text(0, 1, options.label, style).setOrigin(0.5, 0.5);
            this.add(text);
            return;
        }

        const icon = this.scene.add.image(0, 0, options.iconKey)
            .setScale(options.iconScale ?? 3)
            .setOrigin(0.5, 0.5);

        if (options.label.length === 0)
        {
            this.add(icon);
            return;
        }

        const text = this.scene.add.text(0, 0, options.label, style).setOrigin(0, 0.5);
        const gap = 10;
        const totalWidth = icon.displayWidth + gap + text.width;

        icon.setPosition(-totalWidth / 2 + icon.displayWidth / 2, 0);
        text.setPosition(-totalWidth / 2 + icon.displayWidth + gap, 1);
        this.add([icon, text]);
    }

    private bindInteraction (
        frame: PixelFrame,
        options: IPixelButtonOptions,
        baseTint: number,
        hoverTint: number
    ): void
    {
        const hitArea = this.scene.add.rectangle(0, 0, options.width, options.height, 0x000000, 0)
            .setInteractive({ useHandCursor: true });
        this.add(hitArea);

        hitArea.on('pointerover', () => frame.setFrameTint(hoverTint));
        hitArea.on('pointerout', () =>
        {
            frame.setFrameTint(baseTint);
            this.setScale(1);
        });
        hitArea.on('pointerdown', () => this.setScale(0.97));
        hitArea.on('pointerup', () =>
        {
            this.setScale(1);
            options.onClick();
        });
    }
}
