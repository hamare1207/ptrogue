import { GameObjects, Scene } from 'phaser';
import { PALETTE, PALETTE_HEX, SCREEN, makeTextStyle } from '../theme';
import { PixelButton } from './PixelButton';
import { PixelFrame } from './PixelFrame';

export interface IModalOverlayOptions
{
    title: string;
    iconKey?: string;
    iconScale?: number;
    width: number;
    height: number;
    closeLabel?: string;
    onClose: () => void;
}

/**
 * 暗転背景 + 9-slice パネル + タイトル + 閉じるボタンを備えた共通モーダル枠。
 */
export class ModalOverlay extends GameObjects.Container
{
    public readonly content: GameObjects.Container;

    constructor (scene: Scene, options: IModalOverlayOptions)
    {
        super(scene, SCREEN.centerX, SCREEN.centerY);
        this.setDepth(200);

        const backdrop = scene.add.rectangle(0, 0, SCREEN.width, SCREEN.height, PALETTE.black, 0.76)
            .setInteractive();

        const panel = new PixelFrame(scene, {
            width: options.width,
            height: options.height,
            tileScale: 3,
            tint: PALETTE.darker
        });

        this.content = scene.add.container(0, 0);

        const headerY = -options.height / 2 + 46;
        const headerItems = this.buildHeader(options, headerY);

        const closeBtn = new PixelButton(scene, {
            x: 0,
            y: options.height / 2 - 44,
            width: 160,
            height: 44,
            label: options.closeLabel ?? 'CLOSE',
            fontSize: 17,
            onClick: options.onClose
        });

        this.add([backdrop, panel, ...headerItems, this.content, closeBtn]);
        scene.add.existing(this);
    }

    private buildHeader (
        options: IModalOverlayOptions,
        headerY: number
    ): GameObjects.GameObject[]
    {
        const titleStyle = makeTextStyle(22, PALETTE_HEX.white, { bold: true });

        if (!options.iconKey)
        {
            const title = this.scene.add.text(0, headerY, options.title, titleStyle)
                .setOrigin(0.5);
            return [title];
        }

        const leftX = -options.width / 2 + 48;
        const icon = this.scene.add.image(leftX, headerY, options.iconKey)
            .setScale(options.iconScale ?? 3.5);
        const title = this.scene.add.text(leftX + 34, headerY, options.title, titleStyle)
            .setOrigin(0, 0.5);

        return [icon, title];
    }
}
