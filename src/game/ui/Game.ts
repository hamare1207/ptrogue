import { GameObjects, Scene } from 'phaser';
import { EventBus } from '../EventBus';
import { ChessBoardView, SideColor } from './components/ChessBoardView';
import { ModalOverlay } from './components/ModalOverlay';
import { IPerkCardData, PerkCard } from './components/PerkCard';
import { PixelButton } from './components/PixelButton';
import { PixelFrame } from './components/PixelFrame';
import { PALETTE, PALETTE_HEX, makeTextStyle } from './theme';

const LAYOUT = {
    leftX: 120,
    boardLeft: 244,
    boardTop: 128,
    rightX: 892
} as const;

interface IActivePerkMock
{
    iconKey: string;
    iconScale: number;
    name: string;
    subtitle: string;
}

const MOCK_ACTIVE_PERKS: readonly IActivePerkMock[] = [
    { iconKey: 'strat2', iconScale: 3, name: 'FLANK STEP', subtitle: 'Pawn +1 diag' },
    { iconKey: 'handshake', iconScale: 1.5, name: 'TRUCE', subtitle: 'First hit null' },
    { iconKey: 'spanner', iconScale: 3, name: 'TEMPERED', subtitle: 'Rook +1 shield' }
];

const MOCK_DRAFT_PERKS: readonly IPerkCardData[] = [
    { iconKey: 'CrossSowrd', iconScale: 3, name: 'BLOODLUST', description: 'Gain +1 extra move\nafter a capture.' },
    { iconKey: 'strat', iconScale: 3, name: 'PHANTOM STEP', description: 'Knights may jump\nthrough friendly units.' },
    { iconKey: 'crown1', iconScale: 6, name: 'ROYAL GUARD', description: 'King starts with\n1 barrier charge.' }
];

const DEFAULT_LOG_HINT = 'Click any piece,\nthen click a tile\nto test movement.';

export class Game extends Scene
{
    private board!: ChessBoardView;
    private turnText!: GameObjects.Text;
    private logText!: GameObjects.Text;
    private moveLogs: string[] = [];
    private draftModal: ModalOverlay | null = null;

    constructor ()
    {
        super('Game');
    }

    create ()
    {
        this.cameras.main.setBackgroundColor(PALETTE.darkest);

        this.buildTopHeader();
        this.buildLeftSidebar();
        this.buildBoard();
        this.buildRightSidebar();

        EventBus.emit('current-scene-ready', this);
    }

    public changeScene (): void
    {
        this.scene.start('GameOver');
    }

    private buildTopHeader (): void
    {
        this.add.image(500, 46, 'linedemo').setScale(10, 2).setAlpha(0.45);

        this.add.image(258, 78, 'flag').setScale(2);
        this.add.text(
            286,
            78,
            "FLOOR 01 / 05  —  THE PAWN'S TRIAL",
            makeTextStyle(20, PALETTE_HEX.white, { bold: true })
        ).setOrigin(0, 0.5);

        new PixelButton(this, {
            x: 68,
            y: 44,
            width: 96,
            height: 44,
            label: 'HOME',
            iconKey: 'home',
            iconScale: 1.5,
            tileScale: 2,
            fontSize: 14,
            onClick: () => this.scene.start('MainMenu')
        });

        new PixelButton(this, {
            x: 174,
            y: 44,
            width: 96,
            height: 44,
            label: 'RESET',
            iconKey: 'back-page',
            iconScale: 2.5,
            tileScale: 2,
            fontSize: 14,
            onClick: () => this.resetMockMatch()
        });
    }

    private buildLeftSidebar (): void
    {
        // Run Status Card
        new PixelFrame(this, {
            x: LAYOUT.leftX,
            y: 213,
            width: 204,
            height: 170,
            tileScale: 3,
            tint: PALETTE.darker
        });

        this.add.image(50, 158, 'crown1').setScale(3);
        this.add.text(74, 158, 'RUN STATUS', makeTextStyle(15, PALETTE_HEX.white, { bold: true }))
            .setOrigin(0, 0.5);

        this.add.text(
            36,
            194,
            'GOLD   : 120 G\nPIECES : 16 / 16\nSTREAK : 02 WIN',
            makeTextStyle(14, PALETTE_HEX.light, { lineSpacing: 10 })
        );

        // Active Perks List
        new PixelFrame(this, {
            x: LAYOUT.leftX,
            y: 480,
            width: 204,
            height: 316,
            tileScale: 3,
            tint: PALETTE.darker
        });

        this.add.image(50, 352, 'park-card').setScale(3);
        this.add.text(74, 352, 'ACTIVE PERKS', makeTextStyle(15, PALETTE_HEX.white, { bold: true }))
            .setOrigin(0, 0.5);

        MOCK_ACTIVE_PERKS.forEach((perk, idx) =>
        {
            const y = 412 + idx * 74;

            new PixelFrame(this, {
                x: LAYOUT.leftX,
                y,
                width: 174,
                height: 60,
                tileScale: 2,
                tint: PALETTE.mid
            });

            this.add.image(54, y, perk.iconKey).setScale(perk.iconScale);
            this.add.text(76, y - 10, perk.name, makeTextStyle(13, PALETTE_HEX.white, { bold: true }))
                .setOrigin(0, 0.5);
            this.add.text(76, y + 10, perk.subtitle, makeTextStyle(12, PALETTE_HEX.light))
                .setOrigin(0, 0.5);
        });
    }

    private buildBoard (): void
    {
        this.board = new ChessBoardView(this, {
            x: LAYOUT.boardLeft,
            y: LAYOUT.boardTop,
            onMove: (notation, nextTurn) => this.handleBoardMove(notation, nextTurn)
        });
    }

    private buildRightSidebar (): void
    {
        // Turn Indicator
        new PixelFrame(this, {
            x: LAYOUT.rightX,
            y: 171,
            width: 224,
            height: 86,
            tileScale: 3,
            tint: PALETTE.darker
        });

        this.turnText = this.add.text(
            LAYOUT.rightX,
            171,
            'TURN: WHITE',
            makeTextStyle(20, PALETTE_HEX.white, { bold: true })
        ).setOrigin(0.5);

        // Move Log
        new PixelFrame(this, {
            x: LAYOUT.rightX,
            y: 352,
            width: 224,
            height: 240,
            tileScale: 3,
            tint: PALETTE.darker
        });

        this.add.text(800, 254, 'MOVE LOG (MOCK)', makeTextStyle(14, PALETTE_HEX.white, { bold: true }));
        this.logText = this.add.text(800, 282, DEFAULT_LOG_HINT, makeTextStyle(13, PALETTE_HEX.light, { lineSpacing: 6 }));

        // Actions
        new PixelButton(this, {
            x: LAYOUT.rightX,
            y: 522,
            width: 220,
            height: 54,
            label: 'PERK DRAFT',
            iconKey: 'park-card',
            iconScale: 3,
            fontSize: 16,
            onClick: () => this.openPerkDraftModal()
        });

        new PixelButton(this, {
            x: LAYOUT.rightX,
            y: 590,
            width: 220,
            height: 54,
            label: 'GAME OVER',
            iconKey: 'warning',
            iconScale: 3,
            fontSize: 16,
            onClick: () => this.changeScene()
        });
    }

    private handleBoardMove (notation: string, nextTurn: SideColor): void
    {
        this.moveLogs.push(notation);
        this.logText.setText(this.moveLogs.slice(-8).join('\n'));
        this.turnText.setText(`TURN: ${nextTurn.toUpperCase()}`);
    }

    private resetMockMatch (): void
    {
        this.board.reset();
        this.moveLogs = [];
        this.logText.setText(DEFAULT_LOG_HINT);
        this.turnText.setText('TURN: WHITE');
    }

    private closeDraftModal (): void
    {
        this.draftModal?.destroy(true);
        this.draftModal = null;
        this.board.setLocked(false);
    }

    private openPerkDraftModal (): void
    {
        this.closeDraftModal();
        this.board.setLocked(true);

        const modal = new ModalOverlay(this, {
            title: 'CHOOSE A PERK (MOCKUP)',
            width: 740,
            height: 430,
            closeLabel: 'SKIP',
            onClose: () => this.closeDraftModal()
        });

        MOCK_DRAFT_PERKS.forEach((perk, idx) =>
        {
            modal.content.add(new PerkCard(this, {
                x: -226 + idx * 226,
                y: 0,
                width: 204,
                height: 244,
                data: perk,
                onSelect: () => this.closeDraftModal()
            }));
        });

        this.draftModal = modal;
    }
}
