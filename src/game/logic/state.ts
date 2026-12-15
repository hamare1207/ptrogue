import type {
    Board,
    Color,
    File,
    IGameState,
    IPiece,
    IPosition,
    PieceType,
    Rank
} from '../data/types.ts';

const BACK_RANK_ORDER: readonly PieceType[] = [
    'rook',
    'knight',
    'bishop',
    'queen',
    'king',
    'bishop',
    'knight',
    'rook'
];

const FILE_NAMES = 'abcdefgh';

export function opponentOf (color: Color): Color
{
    return color === 'white' ? 'black' : 'white';
}

export function isInsideBoard (file: number, rank: number): boolean
{
    return file >= 0 && file <= 7 && rank >= 0 && rank <= 7;
}

export function toPosition (file: number, rank: number): IPosition
{
    return {
        file: file as File,
        rank: rank as Rank
    };
}

export function positionsEqual (a: IPosition, b: IPosition): boolean
{
    return a.file === b.file && a.rank === b.rank;
}

export function toAlgebraic (pos: IPosition): string
{
    return `${FILE_NAMES[pos.file]}${pos.rank + 1}`;
}

export function getPieceAt (board: Board, pos: IPosition): IPiece | null
{
    return board[pos.rank][pos.file];
}

export function setPieceAt (board: Board, pos: IPosition, piece: IPiece | null): void
{
    board[pos.rank][pos.file] = piece;
}

export function createPiece (
    id: number,
    type: PieceType,
    color: Color,
    hasMoved: boolean = false,
    data: Record<string, unknown> = {}
): IPiece
{
    return {
        id,
        type,
        color,
        hasMoved,
        data: { ...data }
    };
}

export function createEmptyBoard (): Board
{
    return Array.from({ length: 8 }, () => Array<IPiece | null>(8).fill(null));
}

export function findKingPosition (board: Board, color: Color): IPosition | null
{
    for (let rank = 0; rank < 8; rank++)
    {
        for (let file = 0; file < 8; file++)
        {
            const piece = board[rank][file];
            if (piece && piece.color === color && piece.type === 'king')
            {
                return toPosition(file, rank);
            }
        }
    }
    return null;
}

export function cloneState (state: IGameState): IGameState
{
    return structuredClone(state);
}

/**
 * 標準チェスの初期盤面を生成する。
 * rank 0 = 1段目（白のバックランク）、rank 7 = 8段目（黒のバックランク）。
 */
export function createInitialState (): IGameState
{
    const board = createEmptyBoard();
    let nextId = 1;

    for (let file = 0; file < 8; file++)
    {
        board[0][file] = createPiece(nextId++, BACK_RANK_ORDER[file], 'white');
        board[1][file] = createPiece(nextId++, 'pawn', 'white');
        board[6][file] = createPiece(nextId++, 'pawn', 'black');
        board[7][file] = createPiece(nextId++, BACK_RANK_ORDER[file], 'black');
    }

    return {
        board,
        turn: 'white',
        castling: {
            white: { kingside: true, queenside: true },
            black: { kingside: true, queenside: true }
        },
        enPassantTarget: null,
        halfmoveClock: 0,
        fullmoveNumber: 1,
        captured: [],
        status: 'playing',
        moveHistory: [],
        activePerks: [],
        data: {}
    };
}
