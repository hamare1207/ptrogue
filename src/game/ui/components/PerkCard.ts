import { GameObjects, Scene } from 'phaser';
import { PALETTE_HEX, makeTextStyle } from '../theme';
import { PixelButton } from './PixelButton';
import { PixelFrame } from './PixelFrame';

export interface IPerkCardData
{
    iconKey: string;
    iconScale: number;
    name: string;
    description: string;
}

export interface IPerkCardOptions
{
    x: number;
    y: number;
    width?: number;
    height?: number;
    data: IPerkCardData;
    onSelect?: () => void;
}

/**
 * パーク1枚分のカード UI。onSelect を渡すとクリック可能な選択カードになる。
 */
export class PerkCard extends GameObjects.Container
{
    constructor (scene: Scene, options: IPerkCardOptions)
    {
        super(scene, options.x, options.y);

        const width = options.width ?? 192;
        const height = options.height ?? 232;

        if (options.onSelect)
        {
            const button = new PixelButton(scene, {
                x: 0,
                y: 0,
                width,
                height,
                label: '',
                onClick: options.onSelect
            });
            this.add(button);
        }
        else
        {
            const frame = new PixelFrame(scene, {
                width,
                height,
                tileScale: 3
            });
            this.add(frame);
        }

        const icon = scene.add.image(0, -56, options.data.iconKey)
            .setScale(options.data.iconScale);

        const name = scene.add.text(
            0,
            10,
            options.data.name,
            makeTextStyle(15, PALETTE_HEX.darkest, { bold: true })
        ).setOrigin(0.5);

        const description = scene.add.text(
            0,
            58,
            options.data.description,
            makeTextStyle(13, PALETTE_HEX.darker, { align: 'center', lineSpacing: 4 })
        ).setOrigin(0.5);

        this.add([icon, name, description]);
        scene.add.existing(this);
    }
}
