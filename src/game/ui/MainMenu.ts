import { Scene } from 'phaser';
import { EventBus } from '../EventBus';
import { ModalOverlay } from './components/ModalOverlay';
import { IPerkCardData, PerkCard } from './components/PerkCard';
import { PixelButton } from './components/PixelButton';
import { PixelFrame } from './components/PixelFrame';
import { PixelToggle } from './components/PixelToggle';
import { PALETTE, PALETTE_HEX, SCREEN, makeTextStyle } from './theme';

const SAMPLE_PERKS: readonly IPerkCardData[] = [
    { iconKey: 'strat', iconScale: 3, name: 'SWIFT PAWN', description: 'Pawns can move\n1 extra square.' },
    { iconKey: 'caution', iconScale: 6, name: 'FORBIDDEN TILE', description: 'Block enemy access\nto center e4.' },
    { iconKey: 'spanner', iconScale: 6, name: 'IRON ROOK', description: 'Rook survives its\nfirst capture.' }
];

const SHOWCASE_PIECES: readonly string[] = [
    'Pawn',
    'Knight',
    'Bishop',
    'Rook',
    'QueenReal',
    'King'
];

export class MainMenu extends Scene
{
    private activeModal: ModalOverlay | null = null;

    constructor ()
    {
        super('MainMenu');
    }

    create ()
    {
        this.cameras.main.setBackgroundColor(PALETTE.darkest);

        this.buildBackground();
        this.buildTitleHeader();
        this.buildMenuColumn();
        this.buildSummaryCard();
        this.buildFooter();

        EventBus.emit('current-scene-ready', this);
    }

    public changeScene (): void
    {
        this.scene.start('Game');
    }

    private buildBackground (): void
    {
        const tileSize = 32;
        const cols = SCREEN.width / tileSize;
        const rows = SCREEN.height / tileSize;

        for (let row = 0; row < rows; row++)
        {
            for (let col = 0; col < cols; col++)
            {
                const key = (row + col) % 2 === 0 ? 'base-white' : 'base-black';
                this.add.image(col * tileSize + tileSize / 2, row * tileSize + tileSize / 2, key)
                    .setDisplaySize(tileSize, tileSize)
                    .setAlpha(0.06);
            }
        }

        this.add.image(760, 420, 'home-background')
            .setScale(22)
            .setAlpha(0.22);

        this.add.rectangle(SCREEN.centerX, SCREEN.centerY, SCREEN.width - 32, SCREEN.height - 32)
            .setStrokeStyle(4, PALETTE.darker);
    }

    private buildTitleHeader (): void
    {
        this.add.image(SCREEN.centerX, 92, 'linedemo').setScale(8, 3).setAlpha(0.65);

        this.add.image(252, 168, 'decoration1').setScale(4);
        this.add.image(SCREEN.centerX, 130, 'crown1').setScale(5);
        this.add.image(772, 168, 'decoration2').setScale(4);

        this.add.text(SCREEN.centerX, 194, 'PROMOTE TO ROGUE', makeTextStyle(46, PALETTE_HEX.white, { bold: true }))
            .setOrigin(0.5);

        this.add.text(SCREEN.centerX, 244, '= R O G U E  //  UI MOCKUP', makeTextStyle(18, PALETTE_HEX.lightMid, { bold: true }))
            .setOrigin(0.5);

        const spacing = 56;
        const startX = SCREEN.centerX - ((SHOWCASE_PIECES.length - 1) * spacing) / 2;
        SHOWCASE_PIECES.forEach((key, index) =>
        {
            this.add.image(startX + index * spacing, 304, key).setScale(4);
        });
    }

    private buildMenuColumn (): void
    {
        const menuX = 340;

        new PixelButton(this, {
            x: menuX,
            y: 416,
            width: 300,
            height: 64,
            label: 'START RUN',
            iconKey: 'CrossSowrd',
            iconScale: 2,
            fontSize: 22,
            onClick: () => this.changeScene()
        });

        new PixelButton(this, {
            x: menuX,
            y: 498,
            width: 300,
            height: 58,
            label: 'PERK INDEX',
            iconKey: 'park-card',
            iconScale: 3,
            fontSize: 20,
            onClick: () => this.openPerkPreviewModal()
        });

        new PixelButton(this, {
            x: menuX,
            y: 576,
            width: 300,
            height: 58,
            label: 'SETTINGS',
            iconKey: 'gear',
            iconScale: 3,
            fontSize: 20,
            onClick: () => this.openSettingsModal()
        });
    }

    private buildSummaryCard (): void
    {
        const card = this.add.container(720, 496);

        const frame = new PixelFrame(this, {
            width: 320,
            height: 216,
            tileScale: 3,
            tint: PALETTE.darker
        });

        const title = this.add.text(-132, -82, 'RUN SUMMARY (MOCK)', makeTextStyle(15, PALETTE_HEX.white, { bold: true }));
        const podiumIcon = this.add.image(-106, -24, 'podium').setScale(3);
        const stats = this.add.text(
            -62,
            -46,
            'BEST FLOOR : 07\nWINS       : 12\nPERKS SEEN : 18/30',
            makeTextStyle(15, PALETTE_HEX.light, { lineSpacing: 8 })
        );

        const tipIcon = this.add.image(-106, 56, 'Wakaba mark').setScale(3);
        const tip = this.add.text(
            -62,
            40,
            'Click START RUN to\npreview the Battle UI.',
            makeTextStyle(14, PALETTE_HEX.white, { lineSpacing: 6 })
        );

        card.add([frame, title, podiumIcon, stats, tipIcon, tip]);
    }

    private buildFooter (): void
    {
        this.add.image(SCREEN.centerX, 680, 'linedemo').setScale(10, 2.5).setAlpha(0.5);
        this.add.text(
            SCREEN.centerX,
            728,
            'MONOCHROME PIXEL UI MOCKUP  •  ASSETS COMPOSITED FROM 8x8 / 16x16 TILES',
            makeTextStyle(13, PALETTE_HEX.mid)
        ).setOrigin(0.5);
    }

    private closeModal (): void
    {
        this.activeModal?.destroy(true);
        this.activeModal = null;
    }

    private openSettingsModal (): void
    {
        this.closeModal();

        const modal = new ModalOverlay(this, {
            title: 'SETTINGS',
            iconKey: 'gear',
            width: 460,
            height: 360,
            onClose: () => this.closeModal()
        });

        modal.content.add([
            new PixelToggle(this, { x: 0, y: -52, label: 'SOUND FX', initialValue: true }),
            new PixelToggle(this, { x: 0, y: 12, label: 'MOVE HINTS', initialValue: true }),
            new PixelToggle(this, { x: 0, y: 76, label: 'HIGH CONTRAST', initialValue: false })
        ]);

        this.activeModal = modal;
    }

    private openPerkPreviewModal (): void
    {
        this.closeModal();

        const modal = new ModalOverlay(this, {
            title: 'PERK CARD SAMPLES',
            iconKey: 'park-card',
            width: 680,
            height: 420,
            onClose: () => this.closeModal()
        });

        SAMPLE_PERKS.forEach((perk, idx) =>
        {
            modal.content.add(new PerkCard(this, {
                x: -204 + idx * 204,
                y: -8,
                width: 184,
                height: 224,
                data: perk
            }));
        });

        this.activeModal = modal;
    }
}
