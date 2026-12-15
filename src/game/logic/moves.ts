import type {
    Board,
    Color,
    GameStatus,
    IGameState,
    IMove,
    IPiece,
    IPieceSnapshot,
    IPosition,
    MoveFlag,
    PromotionType
} from '../data/types.ts';
import {
    applyPerksAfterMove,
    applyPerksOnTurnEnd,
    modifyPseudoMovesWithPerks
} from './perks.ts';
import {
    cloneState,
    findKingPosition,
    getPieceAt,
    isInsideBoard,
    opponentOf,
    positionsEqual,
    setPieceAt,
    toPosition
} from './state.ts';

const PROMOTION_TYPES: readonly PromotionType[] = ['queen', 'rook', 'bishop', 'knight'];

const KNIGHT_OFFSETS: readonly [number, number][] = [
    [1, 2], [2, 1], [2, -1], [1, -2],
    [-1, -2], [-2, -1], [-2, 1], [-1, 2]
];

const KING_OFFSETS: readonly [number, number][] = [
    [-1, -1], [0, -1], [1, -1],
    [-1, 0], [1, 0],
    [-1, 1], [0, 1], [1, 1]
];

const BISHOP_DIRS: readonly [number, number][] = [
    [1, 1], [1, -1], [-1, 1], [-1, -1]
];

const ROOK_DIRS: readonly [number, number][] = [
    [1, 0], [-1, 0], [0, 1], [0, -1]
];

const QUEEN_DIRS: readonly [number, number][] = [
    ...BISHOP_DIRS,
    ...ROOK_DIRS
];

function snapshotOf (piece: IPiece): IPieceSnapshot
{
    return {
        id: piece.id,
        type: piece.type,
        color: piece.color
    };
}

function createMove (
    from: IPosition,
    to: IPosition,
    piece: IPiece,
    captured: IPiece | null,
    promotion: PromotionType | null,
    flags: MoveFlag[]
): IMove
{
    return {
        from,
        to,
        piece: snapshotOf(piece),
        captured: captured ? snapshotOf(captured) : null,
        promotion,
        flags
    };
}

/**
 * 指定マスが byColor 側の駒から攻撃されているかを判定する。
 */
export function isSquareAttacked (board: Board, target: IPosition, byColor: Color): boolean
{
    // ポーンからの攻撃（byColor の進行方向とは逆向きに辿る）
    const pawnDir = byColor === 'white' ? 1 : -1;
    const pawnRank = target.rank - pawnDir;
    for (const df of [-1, 1])
    {
        const pf = target.file + df;
        if (isInsideBoard(pf, pawnRank))
        {
            const p = board[pawnRank][pf];
            if (p && p.color === byColor && p.type === 'pawn')
            {
                return true;
            }
        }
    }

    // ナイトからの攻撃
    for (const [df, dr] of KNIGHT_OFFSETS)
    {
        const nf = target.file + df;
        const nr = target.rank + dr;
        if (isInsideBoard(nf, nr))
        {
            const p = board[nr][nf];
            if (p && p.color === byColor && p.type === 'knight')
            {
                return true;
            }
        }
    }

    // キングからの攻撃
    for (const [df, dr] of KING_OFFSETS)
    {
        const kf = target.file + df;
        const kr = target.rank + dr;
        if (isInsideBoard(kf, kr))
        {
            const p = board[kr][kf];
            if (p && p.color === byColor && p.type === 'king')
            {
                return true;
            }
        }
    }

    // 斜め（ビショップ / クイーン）
    if (isRayAttacked(board, target, byColor, BISHOP_DIRS, 'bishop'))
    {
        return true;
    }

    // 縦横（ルーク / クイーン）
    if (isRayAttacked(board, target, byColor, ROOK_DIRS, 'rook'))
    {
        return true;
    }

    return false;
}

function isRayAttacked (
    board: Board,
    target: IPosition,
    byColor: Color,
    dirs: readonly [number, number][],
    sliderType: 'bishop' | 'rook'
): boolean
{
    for (const [df, dr] of dirs)
    {
        let f = target.file + df;
        let r = target.rank + dr;

        while (isInsideBoard(f, r))
        {
            const p = board[r][f];
            if (p)
            {
                if (p.color === byColor && (p.type === sliderType || p.type === 'queen'))
                {
                    return true;
                }
                break;
            }
            f += df;
            r += dr;
        }
    }
    return false;
}

export function isInCheck (board: Board, color: Color): boolean
{
    const kingPos = findKingPosition(board, color);
    if (!kingPos)
    {
        return false;
    }
    return isSquareAttacked(board, kingPos, opponentOf(color));
}

function generatePawnMoves (state: IGameState, from: IPosition, piece: IPiece): IMove[]
{
    const moves: IMove[] = [];
    const dir = piece.color === 'white' ? 1 : -1;
    const startRank = piece.color === 'white' ? 1 : 6;
    const promoRank = piece.color === 'white' ? 7 : 0;

    // 1マス前進
    const oneRank = from.rank + dir;
    if (isInsideBoard(from.file, oneRank) && !state.board[oneRank][from.file])
    {
        const to = toPosition(from.file, oneRank);
        if (oneRank === promoRank)
        {
            for (const promo of PROMOTION_TYPES)
            {
                moves.push(createMove(from, to, piece, null, promo, ['promotion']));
            }
        }
        else
        {
            moves.push(createMove(from, to, piece, null, null, ['normal']));

            // 初期位置からの2マス前進
            const twoRank = from.rank + dir * 2;
            if (from.rank === startRank && !state.board[twoRank][from.file])
            {
                moves.push(createMove(
                    from,
                    toPosition(from.file, twoRank),
                    piece,
                    null,
                    null,
                    ['double-push']
                ));
            }
        }
    }

    // 斜め捕獲 & アンパッサン
    for (const df of [-1, 1])
    {
        const cf = from.file + df;
        const cr = from.rank + dir;
        if (!isInsideBoard(cf, cr))
        {
            continue;
        }

        const to = toPosition(cf, cr);
        const targetPiece = state.board[cr][cf];

        if (targetPiece && targetPiece.color !== piece.color)
        {
            if (cr === promoRank)
            {
                for (const promo of PROMOTION_TYPES)
                {
                    moves.push(createMove(from, to, piece, targetPiece, promo, ['capture', 'promotion']));
                }
            }
            else
            {
                moves.push(createMove(from, to, piece, targetPiece, null, ['capture']));
            }
        }
        else if (state.enPassantTarget && positionsEqual(state.enPassantTarget, to))
        {
            const capturedPawn = state.board[from.rank][cf];
            if (capturedPawn && capturedPawn.color !== piece.color && capturedPawn.type === 'pawn')
            {
                moves.push(createMove(from, to, piece, capturedPawn, null, ['capture', 'en-passant']));
            }
        }
    }

    return moves;
}

function generateStepMoves (
    board: Board,
    from: IPosition,
    piece: IPiece,
    offsets: readonly [number, number][]
): IMove[]
{
    const moves: IMove[] = [];

    for (const [df, dr] of offsets)
    {
        const nf = from.file + df;
        const nr = from.rank + dr;
        if (!isInsideBoard(nf, nr))
        {
            continue;
        }

        const target = board[nr][nf];
        const to = toPosition(nf, nr);

        if (!target)
        {
            moves.push(createMove(from, to, piece, null, null, ['normal']));
        }
        else if (target.color !== piece.color)
        {
            moves.push(createMove(from, to, piece, target, null, ['capture']));
        }
    }

    return moves;
}

function generateSlideMoves (
    board: Board,
    from: IPosition,
    piece: IPiece,
    dirs: readonly [number, number][]
): IMove[]
{
    const moves: IMove[] = [];

    for (const [df, dr] of dirs)
    {
        let nf = from.file + df;
        let nr = from.rank + dr;

        while (isInsideBoard(nf, nr))
        {
            const target = board[nr][nf];
            const to = toPosition(nf, nr);

            if (!target)
            {
                moves.push(createMove(from, to, piece, null, null, ['normal']));
            }
            else
            {
                if (target.color !== piece.color)
                {
                    moves.push(createMove(from, to, piece, target, null, ['capture']));
                }
                break;
            }

            nf += df;
            nr += dr;
        }
    }

    return moves;
}

function generateCastlingMoves (state: IGameState, from: IPosition, king: IPiece): IMove[]
{
    const moves: IMove[] = [];
    const color = king.color;
    const homeRank = color === 'white' ? 0 : 7;

    if (king.hasMoved || from.file !== 4 || from.rank !== homeRank)
    {
        return moves;
    }

    if (isInCheck(state.board, color))
    {
        return moves;
    }

    const enemy = opponentOf(color);
    const rights = state.castling[color];

    // キングサイドキャスリング (e -> g)
    if (rights.kingside)
    {
        const rook = state.board[homeRank][7];
        const pathClear = !state.board[homeRank][5] && !state.board[homeRank][6];
        if (rook && rook.color === color && rook.type === 'rook' && !rook.hasMoved && pathClear)
        {
            if (
                !isSquareAttacked(state.board, toPosition(5, homeRank), enemy) &&
                !isSquareAttacked(state.board, toPosition(6, homeRank), enemy)
            )
            {
                moves.push(createMove(
                    from,
                    toPosition(6, homeRank),
                    king,
                    null,
                    null,
                    ['castle-kingside']
                ));
            }
        }
    }

    // クイーンサイドキャスリング (e -> c)
    if (rights.queenside)
    {
        const rook = state.board[homeRank][0];
        const pathClear =
            !state.board[homeRank][1] &&
            !state.board[homeRank][2] &&
            !state.board[homeRank][3];
        if (rook && rook.color === color && rook.type === 'rook' && !rook.hasMoved && pathClear)
        {
            if (
                !isSquareAttacked(state.board, toPosition(3, homeRank), enemy) &&
                !isSquareAttacked(state.board, toPosition(2, homeRank), enemy)
            )
            {
                moves.push(createMove(
                    from,
                    toPosition(2, homeRank),
                    king,
                    null,
                    null,
                    ['castle-queenside']
                ));
            }
        }
    }

    return moves;
}

function generatePseudoLegalMovesForPiece (state: IGameState, from: IPosition): IMove[]
{
    const piece = getPieceAt(state.board, from);
    if (!piece)
    {
        return [];
    }

    let baseMoves: IMove[];
    switch (piece.type)
    {
        case 'pawn':
            baseMoves = generatePawnMoves(state, from, piece);
            break;
        case 'knight':
            baseMoves = generateStepMoves(state.board, from, piece, KNIGHT_OFFSETS);
            break;
        case 'bishop':
            baseMoves = generateSlideMoves(state.board, from, piece, BISHOP_DIRS);
            break;
        case 'rook':
            baseMoves = generateSlideMoves(state.board, from, piece, ROOK_DIRS);
            break;
        case 'queen':
            baseMoves = generateSlideMoves(state.board, from, piece, QUEEN_DIRS);
            break;
        case 'king':
            baseMoves = [
                ...generateStepMoves(state.board, from, piece, KING_OFFSETS),
                ...generateCastlingMoves(state, from, piece)
            ];
            break;
    }

    return modifyPseudoMovesWithPerks(state, from, piece, baseMoves);
}

function applyMoveToBoard (board: Board, move: IMove): IPiece | null
{
    const movingPiece = getPieceAt(board, move.from);
    if (!movingPiece)
    {
        return null;
    }

    let capturedPiece: IPiece | null = null;
    if (move.flags.includes('en-passant'))
    {
        const epPos = toPosition(move.to.file, move.from.rank);
        capturedPiece = getPieceAt(board, epPos);
        setPieceAt(board, epPos, null);
    }
    else
    {
        capturedPiece = getPieceAt(board, move.to);
    }

    setPieceAt(board, move.from, null);
    movingPiece.hasMoved = true;
    if (move.promotion)
    {
        movingPiece.type = move.promotion;
    }
    setPieceAt(board, move.to, movingPiece);

    if (move.flags.includes('castle-kingside'))
    {
        const rookFrom = toPosition(7, move.from.rank);
        const rookTo = toPosition(5, move.from.rank);
        const rook = getPieceAt(board, rookFrom);
        if (rook)
        {
            rook.hasMoved = true;
            setPieceAt(board, rookFrom, null);
            setPieceAt(board, rookTo, rook);
        }
    }
    else if (move.flags.includes('castle-queenside'))
    {
        const rookFrom = toPosition(0, move.from.rank);
        const rookTo = toPosition(3, move.from.rank);
        const rook = getPieceAt(board, rookFrom);
        if (rook)
        {
            rook.hasMoved = true;
            setPieceAt(board, rookFrom, null);
            setPieceAt(board, rookTo, rook);
        }
    }

    return capturedPiece;
}

function cloneBoardOnly (board: Board): Board
{
    return board.map((row) =>
        row.map((cell) => (cell ? { ...cell, data: { ...cell.data } } : null))
    );
}

/**
 * 指定マスの駒が指せる合法手一覧を返す。
 */
export function getLegalMovesFrom (state: IGameState, from: IPosition): IMove[]
{
    const piece = getPieceAt(state.board, from);
    if (!piece)
    {
        return [];
    }

    const pseudoMoves = generatePseudoLegalMovesForPiece(state, from);
    const legalMoves: IMove[] = [];

    for (const move of pseudoMoves)
    {
        const testBoard = cloneBoardOnly(state.board);
        applyMoveToBoard(testBoard, move);
        if (!isInCheck(testBoard, piece.color))
        {
            legalMoves.push(move);
        }
    }

    return legalMoves;
}

/**
 * 指定陣営のすべての合法手を生成する。
 */
export function generateLegalMoves (state: IGameState, color: Color = state.turn): IMove[]
{
    const moves: IMove[] = [];

    for (let rank = 0; rank < 8; rank++)
    {
        for (let file = 0; file < 8; file++)
        {
            const piece = state.board[rank][file];
            if (piece && piece.color === color)
            {
                moves.push(...getLegalMovesFrom(state, toPosition(file, rank)));
            }
        }
    }

    return moves;
}

function updateCastlingRights (state: IGameState, move: IMove): void
{
    const color = move.piece.color;

    if (move.piece.type === 'king')
    {
        state.castling[color].kingside = false;
        state.castling[color].queenside = false;
    }

    const disableRookSide = (pos: IPosition) =>
    {
        if (pos.rank === 0)
        {
            if (pos.file === 0)
            {
                state.castling.white.queenside = false;
            }
            if (pos.file === 7)
            {
                state.castling.white.kingside = false;
            }
        }
        else if (pos.rank === 7)
        {
            if (pos.file === 0)
            {
                state.castling.black.queenside = false;
            }
            if (pos.file === 7)
            {
                state.castling.black.kingside = false;
            }
        }
    };

    disableRookSide(move.from);
    disableRookSide(move.to);
}

function computePositionKey (state: IGameState): string
{
    const rows: string[] = [];
    for (let rank = 0; rank < 8; rank++)
    {
        let row = '';
        for (let file = 0; file < 8; file++)
        {
            const p = state.board[rank][file];
            row += p ? `${p.color[0]}${p.type[0]}` : '..';
        }
        rows.push(row);
    }

    const c = state.castling;
    const castleKey =
        `${c.white.kingside ? 'K' : ''}` +
        `${c.white.queenside ? 'Q' : ''}` +
        `${c.black.kingside ? 'k' : ''}` +
        `${c.black.queenside ? 'q' : ''}`;
    const epKey = state.enPassantTarget
        ? `${state.enPassantTarget.file}${state.enPassantTarget.rank}`
        : '-';

    return `${rows.join('/')}|${state.turn}|${castleKey}|${epKey}`;
}

function isInsufficientMaterial (board: Board): boolean
{
    const minorPieces: { color: Color; type: 'bishop' | 'knight'; squareColor: number }[] = [];

    for (let rank = 0; rank < 8; rank++)
    {
        for (let file = 0; file < 8; file++)
        {
            const p = board[rank][file];
            if (!p || p.type === 'king')
            {
                continue;
            }
            if (p.type === 'pawn' || p.type === 'rook' || p.type === 'queen')
            {
                return false;
            }
            minorPieces.push({
                color: p.color,
                type: p.type,
                squareColor: (rank + file) % 2
            });
        }
    }

    if (minorPieces.length <= 1)
    {
        return true;
    }

    if (minorPieces.length === 2)
    {
        const [a, b] = minorPieces;
        if (a.type === 'bishop' && b.type === 'bishop' && a.squareColor === b.squareColor)
        {
            return true;
        }
    }

    return false;
}

function evaluateGameStatus (state: IGameState, repetitionCount: number): GameStatus
{
    const nextLegalMoves = generateLegalMoves(state, state.turn);
    const checked = isInCheck(state.board, state.turn);

    if (nextLegalMoves.length === 0)
    {
        return checked ? 'checkmate' : 'stalemate';
    }

    if (state.halfmoveClock >= 100 || repetitionCount >= 3 || isInsufficientMaterial(state.board))
    {
        return 'draw';
    }

    return checked ? 'check' : 'playing';
}

/**
 * 1手を適用した新しい IGameState を返す（元の state は変更しない）。
 */
export function applyMove (state: IGameState, move: IMove): IGameState
{
    const next = cloneState(state);

    // 初期盤面がまだカウントされていなければ登録する
    const counts = (next.data.positionCounts as Record<string, number> | undefined) ?? {};
    if (state.moveHistory.length === 0 && Object.keys(counts).length === 0)
    {
        const initKey = computePositionKey(state);
        counts[initKey] = 1;
    }

    const captured = applyMoveToBoard(next.board, move);
    if (captured)
    {
        next.captured.push(captured);
    }

    const perkResult = applyPerksAfterMove(next, move, captured);
    applyPerksOnTurnEnd(next, state.turn);

    updateCastlingRights(next, move);

    next.enPassantTarget = move.flags.includes('double-push')
        ? toPosition(move.from.file, (move.from.rank + move.to.rank) / 2)
        : null;

    const actualCapture = captured !== null && !perkResult.shieldTriggered;
    const isPawnOrCapture = move.piece.type === 'pawn' || actualCapture;
    next.halfmoveClock = isPawnOrCapture ? 0 : next.halfmoveClock + 1;

    if (state.turn === 'black' && !perkResult.grantExtraTurn)
    {
        next.fullmoveNumber += 1;
    }

    if (perkResult.grantExtraTurn)
    {
        next.turn = state.turn;
    }
    else
    {
        next.turn = opponentOf(state.turn);
        next.data.extraTurnUsed = false;
    }

    next.moveHistory.push(move);

    const key = computePositionKey(next);
    counts[key] = (counts[key] ?? 0) + 1;
    next.data.positionCounts = counts;

    next.status = evaluateGameStatus(next, counts[key]);
    return next;
}
