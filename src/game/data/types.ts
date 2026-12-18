// ============================================================
// ptrogue データ型定義
// 普通のチェスを表現する最小構成から始める。
// ローグライク要素（パーク等）は EntityRef / IActivePerk を
// 通じて、駒・マス・陣営・ゲーム全体のどこにでも付与できる。
// ============================================================

/** 陣営 */
export type Color = 'white' | 'black';

/** 駒の種類 */
export type PieceType = 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen' | 'king';

/** ポーンのプロモーション先 */
export type PromotionType = Exclude<PieceType, 'pawn' | 'king'>;

/** 盤面の座標。file: 0-7 (a-h), rank: 0-7 (1-8) */
export type File = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type Rank = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface IPosition
{
    file: File;
    rank: Rank;
}

/** 盤面。board[rank][file] でアクセスする */
export type Board = (IPiece | null)[][];

/**
 * ゲーム内の「何か」への汎用的な参照。
 * パークの付与先など、今後の拡張で色々な対象を指せるようにするための型。
 */
export type EntityRef =
    | { kind: 'piece'; id: number }
    | { kind: 'square'; position: IPosition }
    | { kind: 'side'; color: Color }
    | { kind: 'game' };

/**
 * 駒。
 * id を持たせており、ローグライク化した際に駒が戦闘間で引き継がれることを想定している。
 */
export interface IPiece
{
    id: number;
    type: PieceType;
    color: Color;
    /** 一度でも動いたか（キャスリング権や2マス進みの判定に使う） */
    hasMoved: boolean;
    /** 任意の付加データ。パーク固有の状態などを型に縛られず保持する */
    data: Record<string, unknown>;
}

/**
 * 手の種別。
 * promotion と capture は併存しうる（最終ランクで取る手）など、
 * 1手が複数の種別に該当することがあるため、IMove では配列で持つ。
 */
export type MoveFlag =
    | 'normal'
    | 'capture'
    | 'double-push'
    | 'en-passant'
    | 'castle-kingside'
    | 'castle-queenside'
    | 'promotion';

/** 棋譜用の駒のスナップショット。プロモーション等で元の駒が変化しても記録が変わらないようにする */
export interface IPieceSnapshot
{
    id: number;
    type: PieceType;
    color: Color;
}

/** 1手の表現 */
export interface IMove
{
    from: IPosition;
    to: IPosition;
    /** 動かした駒（手を指した時点のスナップショット） */
    piece: IPieceSnapshot;
    captured: IPieceSnapshot | null;
    promotion: PromotionType | null;
    flags: MoveFlag[];
}

/** キャスリング権 */
export interface ICastlingRights
{
    white: { kingside: boolean; queenside: boolean };
    black: { kingside: boolean; queenside: boolean };
}

/** ゲームの進行状態 */
export type GameStatus =
    | 'playing'
    | 'check'
    | 'checkmate'
    | 'stalemate'
    | 'draw';

/** 盤面を含めたゲーム全体の状態 */
export interface IGameState
{
    board: Board;
    turn: Color;
    castling: ICastlingRights;
    /** アンパッサンの標的マス。無いときは null */
    enPassantTarget: IPosition | null;
    /** 50手ルール用のカウンタ */
    halfmoveClock: number;
    fullmoveNumber: number;
    captured: IPiece[];
    status: GameStatus;
    moveHistory: IMove[];
    /** 発動中のパーク一覧。マスへのパークもここに入る */
    activePerks: IActivePerk[];
    /** 任意の付加データ（ゲーム全体に係る拡張用） */
    data: Record<string, unknown>;
}

/** UI 演出・ポップアップ通知用のゲームイベント */
export type GameEvent =
    | { type: 'move'; from: IPosition; to: IPosition; piece: IPieceSnapshot }
    | { type: 'capture'; at: IPosition; captured: IPieceSnapshot; scoreAdded: number }
    | { type: 'promotion'; at: IPosition; toType: PromotionType }
    | { type: 'castle'; side: 'kingside' | 'queenside'; color: Color }
    | { type: 'perk-effect'; perkId: string; at: IPosition }
    | { type: 'status'; kind: 'check' | 'checkmate' | 'stalemate' | 'draw' | 'resign' | 'round-clear' };

// ============================================================
// ローグライク要素
// ============================================================

/** パークが主に付与される対象の種類（UIへのヒント）。EntityRef の kind と一致させる */
export type PerkScope = EntityRef['kind'];

/**
 * パーク（戦闘後に取得する強化カード）の定義。
 * 効果そのものは logic 側で id ごとに実装する。
 */
export interface IPerk
{
    id: string;
    name: string;
    description: string;
    scope: PerkScope;
    /** 分類用タグ。'offense' / 'defense' / 'terrain' など自由に付けられる */
    tags: string[];
}

/**
 * 発動中のパーク。
 * target で「どの駒・どのマス・どの陣営・ゲーム全体」に付いているかを表す。
 *
 * 例: 敵がそのマスを使用禁止
 * {
 *     perkId: 'forbidden-square',
 *     target: { kind: 'square', position: { file: 4, rank: 4 } },
 *     data: { bannedFor: 'black' }
 * }
 */
export interface IActivePerk
{
    perkId: string;
    target: EntityRef;
    /** パーク固有の付加データ（禁止対象、追加射程など） */
    data: Record<string, unknown>;
}
