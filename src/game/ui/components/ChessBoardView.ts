import { GameObjects, Scene } from 'phaser';
import { PALETTE, PALETTE_HEX, makeTextStyle } from '../theme';

export type SideColor = 'white' | 'black';

interface IMockPiece
{
    color: SideColor;
    key: string;
    sprite: GameObjects.Image;
}

export interface IChessBoardViewOptions
{
    x: number;
    y: number;
    squareSize?: number;
    onMove?: (notation: string, nextTurn: SideColor) => void;
}

const BACK_RANK_KEYS: readonly string[] = [
    'Rook',
    'Knight',
    'Bishop',
    'QueenReal',
    'King',
    'Bishop',
    'Knight',
    'Rook'
];

const FILE_LABELS = 'abcdefgh';

/**
 * 8x8 のチェス盤と駒の描画・クリック移動モックを担当するビュー。
 */
export class ChessBoardView extends GameObjects.Container
{
    private readonly squareSize: number;
    private readonly boardSize: number;
    private readonly onMove?: (notation: string, nextTurn: SideColor) => void;

    private pieces: (IMockPiece | null)[][] = [];
    private selectedSquare: { rank: number; file: number } | null = null;
    private selectionBox!: GameObjects.Rectangle;
    private turn: SideColor = 'white';
    private locked = false;

    constructor (scene: Scene, options: IChessBoardViewOptions)
    {
        super(scene, options.x, options.y);

        this.squareSize = options.squareSize ?? 64;
        this.boardSize = this.squareSize * 8;
        this.onMove = options.onMove;

        this.buildBoardFrame();
        this.buildSquaresAndLabels();
        this.buildSelectionHighlight();
        this.reset();

        scene.add.existing(this);
    }

    public setLocked (locked: boolean): void
    {
        this.locked = locked;
    }

    public reset (): void
    {
        for (const row of this.pieces)
        {
            for (const piece of row)
            {
                piece?.sprite.destroy();
            }
        }

        this.pieces = Array.from({ length: 8 }, () => Array<IMockPiece | null>(8).fill(null));
        this.selectedSquare = null;
        this.selectionBox.setVisible(false);
        this.turn = 'white';

        for (let file = 0; file < 8; file++)
        {
            this.spawnPiece(0, file, 'black', BACK_RANK_KEYS[file]);
            this.spawnPiece(1, file, 'black', 'Pawn');
            this.spawnPiece(6, file, 'white', 'Pawn');
            this.spawnPiece(7, file, 'white', BACK_RANK_KEYS[file]);
        }
    }

    private buildBoardFrame (): void
    {
        const center = this.boardSize / 2;
        const border = this.scene.add.rectangle(
            center,
            center,
            this.boardSize + 16,
            this.boardSize + 16,
            PALETTE.black
        ).setStrokeStyle(4, PALETTE.white);

        this.add(border);
    }

    private buildSquaresAndLabels (): void
    {
        const labelStyle = makeTextStyle(15, PALETTE_HEX.lightMid, { bold: true });

        for (let rank = 0; rank < 8; rank++)
        {
            for (let file = 0; file < 8; file++)
            {
                const isLight = (rank + file) % 2 === 0;
                const key = isLight ? 'base-white' : 'base-black';
                const pos = this.squareCenter(rank, file);

                const tile = this.scene.add.image(pos.x, pos.y, key)
                    .setDisplaySize(this.squareSize, this.squareSize)
                    .setInteractive({ useHandCursor: true });

                tile.on('pointerup', () => this.handleSquareClick(rank, file));
                this.add(tile);
            }

            const ry = rank * this.squareSize + this.squareSize / 2;
            const rankLabel = this.scene.add.text(-20, ry, `${8 - rank}`, labelStyle).setOrigin(0.5);
            this.add(rankLabel);
        }

        for (let file = 0; file < 8; file++)
        {
            const fx = file * this.squareSize + this.squareSize / 2;
            const fileLabel = this.scene.add.text(fx, this.boardSize + 20, FILE_LABELS[file], labelStyle)
                .setOrigin(0.5);
            this.add(fileLabel);
        }
    }

    private buildSelectionHighlight (): void
    {
        this.selectionBox = this.scene.add.rectangle(0, 0, this.squareSize - 4, this.squareSize - 4)
            .setStrokeStyle(4, PALETTE.white)
            .setVisible(false)
            .setDepth(50);

        this.add(this.selectionBox);
    }

    private squareCenter (rank: number, file: number): { x: number; y: number }
    {
        return {
            x: file * this.squareSize + this.squareSize / 2,
            y: rank * this.squareSize + this.squareSize / 2
        };
    }

    private spawnPiece (rank: number, file: number, color: SideColor, key: string): void
    {
        const pos = this.squareCenter(rank, file);
        const sprite = this.scene.add.image(pos.x, pos.y, key)
            .setScale(6)
            .setDepth(20);

        if (color === 'black')
        {
            sprite.setTint(PALETTE.darker);
        }

        this.add(sprite);
        this.pieces[rank][file] = { color, key, sprite };
    }

    private handleSquareClick (rank: number, file: number): void
    {
        if (this.locked)
        {
            return;
        }

        const clicked = this.pieces[rank][file];

        if (!this.selectedSquare)
        {
            if (clicked)
            {
                this.selectSquare(rank, file);
            }
            return;
        }

        const from = this.selectedSquare;
        if (from.rank === rank && from.file === file)
        {
            this.clearSelection();
            return;
        }

        const moving = this.pieces[from.rank][from.file];
        if (!moving)
        {
            this.clearSelection();
            return;
        }

        if (clicked && clicked.color === moving.color)
        {
            this.selectSquare(rank, file);
            return;
        }

        this.executeMockMove(from, { rank, file }, moving, clicked);
    }

    private selectSquare (rank: number, file: number): void
    {
        this.selectedSquare = { rank, file };
        const pos = this.squareCenter(rank, file);
        this.selectionBox.setPosition(pos.x, pos.y).setVisible(true);
    }

    private clearSelection (): void
    {
        this.selectedSquare = null;
        this.selectionBox.setVisible(false);
    }

    private executeMockMove (
        from: { rank: number; file: number },
        to: { rank: number; file: number },
        moving: IMockPiece,
        captured: IMockPiece | null
    ): void
    {
        if (captured)
        {
            captured.sprite.destroy();
        }

        this.pieces[from.rank][from.file] = null;
        this.pieces[to.rank][to.file] = moving;

        const pos = this.squareCenter(to.rank, to.file);
        moving.sprite.setPosition(pos.x, pos.y);

        const notation = `${moving.color[0].toUpperCase()}: ${FILE_LABELS[from.file]}${8 - from.rank}->${FILE_LABELS[to.file]}${8 - to.rank}`;
        this.turn = this.turn === 'white' ? 'black' : 'white';

        this.clearSelection();
        this.onMove?.(notation, this.turn);
    }
}
