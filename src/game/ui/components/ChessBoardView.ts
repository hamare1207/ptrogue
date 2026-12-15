import { GameObjects, Scene } from 'phaser';
import type { Board, IMove, IPosition, PieceType } from '../../data/types.ts';
import { toPosition } from '../../logic/state.ts';
import { PALETTE, PALETTE_HEX, makeTextStyle } from '../theme';

const PIECE_TEXTURES: Record<PieceType, string> = {
    pawn: 'Pawn',
    knight: 'Knight',
    bishop: 'Bishop',
    rook: 'Rook',
    queen: 'QueenReal',
    king: 'King'
};

export interface IChessBoardViewOptions
{
    x: number;
    y: number;
    squareSize?: number;
    onSquareClick: (position: IPosition) => void;
}

/**
 * Renders a board snapshot and forwards square input to the game controller.
 */
export class ChessBoardView extends GameObjects.Container
{
    private readonly squareSize: number;
    private readonly boardSize: number;
    private readonly onSquareClick: (position: IPosition) => void;
    private readonly pieceSprites: GameObjects.Image[] = [];
    private readonly moveMarkers: GameObjects.Arc[] = [];
    private selectionBox!: GameObjects.Rectangle;
    private locked = false;

    constructor (scene: Scene, options: IChessBoardViewOptions)
    {
        super(scene, options.x, options.y);

        this.squareSize = options.squareSize ?? 64;
        this.boardSize = this.squareSize * 8;
        this.onSquareClick = options.onSquareClick;

        this.buildBoardFrame();
        this.buildSquaresAndLabels();
        this.buildSelectionHighlight();

        scene.add.existing(this);
    }

    public setLocked (locked: boolean): void
    {
        this.locked = locked;
    }

    public render (board: Board, selectedSquare: IPosition | null, legalMoves: readonly IMove[]): void
    {
        for (const sprite of this.pieceSprites)
        {
            sprite.destroy();
        }
        this.pieceSprites.length = 0;

        for (const marker of this.moveMarkers)
        {
            marker.destroy();
        }
        this.moveMarkers.length = 0;

        for (let displayRank = 0; displayRank < 8; displayRank++)
        {
            const rank = 7 - displayRank;
            for (let file = 0; file < 8; file++)
            {
                const piece = board[rank][file];
                if (!piece)
                {
                    continue;
                }

                const pos = this.squareCenter(displayRank, file);
                const sprite = this.scene.add.image(pos.x, pos.y, PIECE_TEXTURES[piece.type])
                    .setScale(6)
                    .setDepth(20);

                if (piece.color === 'black')
                {
                    sprite.setTint(PALETTE.darker);
                }

                this.add(sprite);
                this.pieceSprites.push(sprite);
            }
        }

        if (selectedSquare)
        {
            const pos = this.squareCenter(7 - selectedSquare.rank, selectedSquare.file);
            this.selectionBox.setPosition(pos.x, pos.y).setVisible(true);
        }
        else
        {
            this.selectionBox.setVisible(false);
        }

        for (const move of legalMoves)
        {
            const pos = this.squareCenter(7 - move.to.rank, move.to.file);
            const marker = this.scene.add.circle(pos.x, pos.y, 9, PALETTE.darkest, 0.7)
                .setDepth(30);
            this.add(marker);
            this.moveMarkers.push(marker);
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

        for (let displayRank = 0; displayRank < 8; displayRank++)
        {
            for (let file = 0; file < 8; file++)
            {
                const isLight = (displayRank + file) % 2 === 0;
                const key = isLight ? 'base-white' : 'base-black';
                const pos = this.squareCenter(displayRank, file);

                const tile = this.scene.add.image(pos.x, pos.y, key)
                    .setDisplaySize(this.squareSize, this.squareSize)
                    .setInteractive({ useHandCursor: true });

                tile.on('pointerup', () =>
                {
                    if (!this.locked)
                    {
                        this.onSquareClick(toPosition(file, 7 - displayRank));
                    }
                });
                this.add(tile);
            }

            const ry = displayRank * this.squareSize + this.squareSize / 2;
            const rankLabel = this.scene.add.text(-20, ry, `${8 - displayRank}`, labelStyle).setOrigin(0.5);
            this.add(rankLabel);
        }

        for (let file = 0; file < 8; file++)
        {
            const fx = file * this.squareSize + this.squareSize / 2;
            const fileLabel = this.scene.add.text(fx, this.boardSize + 20, 'abcdefgh'[file], labelStyle)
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
}
