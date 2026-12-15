import { GameObjects, Scene } from 'phaser';
import type { IPerkDefinition } from '../data/perks.ts';
import type { PromotionType } from '../data/types.ts';
import { getPerkDefinition } from '../data/perks.ts';
import { GameController, type IGameSnapshot } from '../logic/controller.ts';
import { toAlgebraic } from '../logic/state.ts';
import { EventBus } from '../EventBus';
import { ChessBoardView } from './components/ChessBoardView';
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

const PERK_ICONS: Record<string, string> = {
    'swift-pawn': 'strat',
    'flank-step': 'strat2',
    'iron-shield': 'handshake',
    bloodlust: 'CrossSowrd',
    'phantom-knight': 'Knight',
    'forbidden-square': 'caution',
    'frost-capture': 'warning',
    'royal-stride': 'crown1'
};

const PROMOTION_LABELS: Record<PromotionType, string> = {
    queen: 'QUEEN',
    rook: 'ROOK',
    bishop: 'BISHOP',
    knight: 'KNIGHT'
};

function toPerkCardData (perk: IPerkDefinition): IPerkCardData
{
    return {
        iconKey: PERK_ICONS[perk.id] ?? 'park-card',
        iconScale: 3,
        name: perk.name,
        description: perk.description
    };
}

export class Game extends Scene
{
    private controller!: GameController;
    private unsubscribeController: (() => void) | null = null;
    private latestSnapshot: IGameSnapshot | null = null;
    private board!: ChessBoardView;
    private floorText!: GameObjects.Text;
    private turnText!: GameObjects.Text;
    private runStatusText!: GameObjects.Text;
    private activePerksText!: GameObjects.Text;
    private logText!: GameObjects.Text;
    private activePerkButton!: PixelButton;
    private nextRoundButton!: PixelButton;
    private resignButton!: PixelButton;
    private draftModal: ModalOverlay | null = null;
    private promotionModal: ModalOverlay | null = null;
    private draftChoiceKey = '';
    private promotionChoiceKey = '';

    constructor ()
    {
        super('Game');
    }

    create ()
    {
        this.cameras.main.setBackgroundColor(PALETTE.darkest);
        this.controller = new GameController({ aiDelayMs: 300 });

        this.buildTopHeader();
        this.buildLeftSidebar();
        this.buildBoard();
        this.buildRightSidebar();

        this.unsubscribeController = this.controller.subscribe((snapshot) =>
        {
            this.renderSnapshot(snapshot);
        });
        this.controller.startRun('white');
        this.events.once('shutdown', this.disposeController, this);

        EventBus.emit('current-scene-ready', this);
    }

    private buildTopHeader (): void
    {
        this.add.image(500, 46, 'linedemo').setScale(10, 2).setAlpha(0.45);

        this.add.image(258, 78, 'flag').setScale(2);
        this.floorText = this.add.text(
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
            onClick: () => this.controller.startRun('white')
        });
    }

    private buildLeftSidebar (): void
    {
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
        this.runStatusText = this.add.text(
            36,
            194,
            '',
            makeTextStyle(14, PALETTE_HEX.light, { lineSpacing: 10 })
        );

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
        this.activePerksText = this.add.text(
            38,
            388,
            'No perks yet',
            makeTextStyle(13, PALETTE_HEX.light, { lineSpacing: 10 })
        );
    }

    private buildBoard (): void
    {
        this.board = new ChessBoardView(this, {
            x: LAYOUT.boardLeft,
            y: LAYOUT.boardTop,
            onSquareClick: (position) => this.controller.clickSquare(position)
        });
    }

    private buildRightSidebar (): void
    {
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
            '',
            makeTextStyle(18, PALETTE_HEX.white, { bold: true })
        ).setOrigin(0.5);

        new PixelFrame(this, {
            x: LAYOUT.rightX,
            y: 352,
            width: 224,
            height: 240,
            tileScale: 3,
            tint: PALETTE.darker
        });

        this.add.text(800, 254, 'MOVE LOG', makeTextStyle(14, PALETTE_HEX.white, { bold: true }));
        this.logText = this.add.text(
            800,
            282,
            '',
            makeTextStyle(13, PALETTE_HEX.light, { lineSpacing: 6 })
        );

        this.activePerkButton = new PixelButton(this, {
            x: LAYOUT.rightX,
            y: 522,
            width: 220,
            height: 54,
            label: 'USE ACTIVE PERK',
            iconKey: 'park-card',
            iconScale: 3,
            fontSize: 15,
            onClick: () =>
            {
                const snapshot = this.latestSnapshot;
                if (snapshot?.phase === 'ACTIVE_PERK_TARGET')
                {
                    this.controller.cancelActivePerk();
                    return;
                }

                const perkId = snapshot?.activePerkIds[0];
                if (perkId)
                {
                    this.controller.startActivePerk(perkId);
                }
            }
        });
        this.activePerkButton.setVisible(false);

        this.nextRoundButton = new PixelButton(this, {
            x: LAYOUT.rightX,
            y: 590,
            width: 220,
            height: 54,
            label: 'NEXT FLOOR',
            iconKey: 'flag',
            iconScale: 2,
            fontSize: 16,
            onClick: () => this.controller.nextRound()
        });
        this.nextRoundButton.setVisible(false);

        this.resignButton = new PixelButton(this, {
            x: LAYOUT.rightX,
            y: 658,
            width: 220,
            height: 54,
            label: 'RESIGN',
            iconKey: 'warning',
            iconScale: 3,
            fontSize: 16,
            onClick: () => this.controller.resign()
        });
    }

    private renderSnapshot (snapshot: IGameSnapshot): void
    {
        this.latestSnapshot = snapshot;
        this.floorText.setText(
            `FLOOR ${String(snapshot.round).padStart(2, '0')} / 05  —  THE PAWN'S TRIAL`
        );
        this.board.render(snapshot.state.board, snapshot.selectedSquare, snapshot.legalMoves);
        this.board.setLocked(
            snapshot.phase !== 'PLAYER_TURN' &&
            snapshot.phase !== 'ACTIVE_PERK_TARGET'
        );

        const phaseLabels: Record<IGameSnapshot['phase'], string> = {
            IDLE: 'READY',
            PLAYER_TURN: 'YOUR TURN',
            PROMOTION_SELECT: 'PROMOTE',
            PERK_SELECT: 'CHOOSE A PERK',
            ACTIVE_PERK_TARGET: 'SELECT A TILE',
            AI_THINKING: 'AI THINKING...',
            ROUND_CLEAR: 'FLOOR CLEARED',
            GAME_OVER: 'GAME OVER'
        };
        this.turnText.setText(phaseLabels[snapshot.phase]);

        const remainingPieces = snapshot.state.board.flat()
            .filter((piece) => piece?.color === snapshot.playerColor).length;
        this.runStatusText.setText(
            `FLOOR  : ${String(snapshot.round).padStart(2, '0')} / 05\n` +
            `SCORE  : ${snapshot.score}\n` +
            `PIECES : ${remainingPieces} / 16\n` +
            `CAPTURE: ${snapshot.state.captured.length}`
        );

        const perkNames = snapshot.ownedPerkIds
            .map((id) => getPerkDefinition(id)?.name ?? id)
            .map((name) => `• ${name}`);
        this.activePerksText.setText(perkNames.length > 0 ? perkNames.join('\n') : 'No perks yet');

        const firstMoveIndex = Math.max(0, snapshot.state.moveHistory.length - 8);
        const recentMoves = snapshot.state.moveHistory.slice(firstMoveIndex);
        this.logText.setText(recentMoves.length > 0
            ? recentMoves.map((move, index) =>
            {
                const moveIndex = firstMoveIndex + index;
                const turnNumber = Math.floor(moveIndex / 2) + 1;
                const notation = `${move.piece.type[0].toUpperCase()} ${toAlgebraic(move.from)}-${toAlgebraic(move.to)}`;
                return `${turnNumber}${moveIndex % 2 === 0 ? '.' : '...'} ${notation}`;
            }).join('\n')
            : 'No moves yet');

        this.activePerkButton.setVisible(
            snapshot.phase === 'ACTIVE_PERK_TARGET' || snapshot.activePerkIds.length > 0
        );
        this.nextRoundButton.setVisible(snapshot.phase === 'ROUND_CLEAR');
        this.resignButton.setVisible(snapshot.phase !== 'GAME_OVER' && snapshot.phase !== 'ROUND_CLEAR');

        this.syncPerkDraft(snapshot);
        this.syncPromotionChoice(snapshot);

        if (snapshot.phase === 'GAME_OVER')
        {
            this.scene.start('GameOver', {
                round: snapshot.round,
                score: snapshot.score,
                winner: snapshot.winner
            });
        }
    }

    private syncPerkDraft (snapshot: IGameSnapshot): void
    {
        if (snapshot.phase !== 'PERK_SELECT')
        {
            this.draftModal?.destroy(true);
            this.draftModal = null;
            this.draftChoiceKey = '';
            return;
        }

        const choiceKey = snapshot.perkChoices.map((perk) => perk.id).join(',');
        if (choiceKey === this.draftChoiceKey)
        {
            return;
        }

        this.draftModal?.destroy(true);
        this.draftChoiceKey = choiceKey;

        const modal = new ModalOverlay(this, {
            title: 'CHOOSE A PERK',
            width: 740,
            height: 430,
            closeLabel: 'SKIP',
            onClose: () => this.controller.skipPerk()
        });

        snapshot.perkChoices.forEach((perk, index) =>
        {
            modal.content.add(new PerkCard(this, {
                x: -226 + index * 226,
                y: -4,
                width: 204,
                height: 244,
                data: toPerkCardData(perk),
                onSelect: () => this.controller.choosePerk(perk.id)
            }));
        });

        modal.content.add(new PixelButton(this, {
            x: 244,
            y: -165,
            width: 124,
            height: 36,
            label: `REROLL ${snapshot.rerollsLeft}`,
            fontSize: 12,
            onClick: () => this.controller.rerollPerks()
        }));

        this.draftModal = modal;
    }

    private syncPromotionChoice (snapshot: IGameSnapshot): void
    {
        if (snapshot.phase !== 'PROMOTION_SELECT')
        {
            this.promotionModal?.destroy(true);
            this.promotionModal = null;
            this.promotionChoiceKey = '';
            return;
        }

        const choiceKey = snapshot.promotionChoices.join(',');
        if (choiceKey === this.promotionChoiceKey)
        {
            return;
        }

        this.promotionModal?.destroy(true);
        this.promotionChoiceKey = choiceKey;

        const modal = new ModalOverlay(this, {
            title: 'PROMOTE TO',
            width: 520,
            height: 300,
            closeLabel: 'CANCEL',
            onClose: () => this.controller.cancelPromotion()
        });

        snapshot.promotionChoices.forEach((type, index) =>
        {
            const label = PROMOTION_LABELS[type];
            modal.content.add(new PixelButton(this, {
                x: -150 + index * 100,
                y: 0,
                width: 92,
                height: 64,
                label,
                fontSize: 13,
                onClick: () => this.controller.choosePromotion(type)
            }));
        });

        this.promotionModal = modal;
    }

    private disposeController (): void
    {
        this.unsubscribeController?.();
        this.unsubscribeController = null;
        this.controller.dispose();
    }
}
