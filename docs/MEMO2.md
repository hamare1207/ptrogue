# ローグライクチェス（仮） 詳細クラス設計書

## 1. 設計方針・全体構成

### 1.1 基本方針

本設計書は、4人体制・短期間開発において「迷わず・競合せず・シンプルに実装できること」を最優先としたクラスおよびモジュール設計を定義する。

* **3層シンプル構成**：全体を「① 画面・描画層（React + Phaser）」「② コアロジック層（純粋TypeScript）」「③ 通信・バックエンド層（Workers + D1）」に分離する。


* **データ指向（DOP）の採用**：盤面や駒はクラス継承を行わず、シリアライズ可能な純粋オブジェクト（`GameState`）として扱う。ロジックは `ChessEngine` / `PerkSystem` に集約し、AIの盤面複製（`structuredClone`）や状態保存を単純化する。


* **司令塔の一元化**：画面遷移・ターン進行・入力ロックは `GameController` 1クラスで管理し、PhaserとReactはこれを通じてのみ状態を参照・操作する。
* **全体フィルターの一括適用**：色覚補正・色彩反転・セピア等のフィルターは、アプリ最上位のHTML要素へCSS/SVGフィルターとして適用し、CanvasとUIをまとめて制御する。

### 1.2 ディレクトリ構成

```text
├── src/
│   ├── game/                     # ② コアロジック層（Phaser/Reactに非依存）
│   │   ├── types.ts              # 共通データ型・イベント型定義
│   │   ├── ChessEngine.ts        # チェス基本ルール・合法手・勝敗/ドロー判定
│   │   ├── PerkSystem.ts         # パーク定義辞書・抽選・効果適用・Base64圧縮
│   │   ├── GameController.ts     # 進行管理（FSM）・ターン制御・イベント通知
│   │   └── ai.worker.ts          # ChessAI（Web Worker上で動くミニマックス探索）
│   ├── phaser/                   # ① 描画層（Phaser 3）
│   │   ├── config.ts             # Phaser起動設定（pixelArt: true, 拡大率設定）
│   │   └── GameScene.ts          # 盤面・駒・ハイライト・エフェクト・SE再生
│   ├── ui/                       # ① 画面UI層（React）
│   │   ├── App.tsx               # ルート画面切り替え・全体CSSフィルター適用
│   │   └── components/           # Home, Opening, PerkModal, Promotion, Result, Ranking, Settings, Error
│   └── services/                 # ③ フロント通信・永続化層
│       ├── UserAndSettingsStore.ts # ユーザー情報・設定・LocalStorage管理
│       └── ApiClient.ts          # Cloudflare Workers API通信・エラー変換
└── worker/                       # ③ バックエンド層（Cloudflare Workers + D1）
    ├── schema.sql                # D1テーブル定義（users, scores）
    └── src/index.ts              # HonoによるAPIエンドポイント実装

```

---

## 2. 全体クラス図

```mermaid
classDiagram
    direction TB

    namespace Presentation {
        class ReactUI {
            <<React Components>>
            +App()
            +HomeScreen()
            +OpeningModal()
            +PerkSelectModal()
            +PromotionModal()
            +ActivePerkBar()
            +ResultScreen()
            +RankingModal()
            +SettingsModal()
            +ErrorDialog()
        }
        class GameScene {
            <<Phaser.Scene>>
            -controller: GameController
            -pieceSprites: Map~string, Sprite~
            -tileGraphics: Graphics
            +preload()
            +create()
            +syncBoard(state: GameState)
            +showHighlights(positions: Pos[])
            +playEvents(events: GameEvent[]): Promise~void~
            -handlePointerDown(pointer)
        }
    }

    namespace CoreLogic {
        class GameController {
            -state: GameState
            -phase: GamePhase
            -selectedPos: Pos | null
            -legalMoves: Pos[]
            -pendingPromoMove: Move | null
            -perkChoices: PerkDef[]
            -engine: ChessEngine
            -perks: PerkSystem
            -aiWorker: Worker
            +subscribe(listener): () => void
            +startRun(playerColor: Color)
            +clickSquare(pos: Pos)
            +choosePromotion(type: PieceType)
            +choosePerk(perkId: string)
            +rerollPerks()
            +startActivePerk(perkId: string)
            +resign()
            -executePlayerMove(from: Pos, to: Pos, promo?: PieceType)
            -runAITurn()
            -handleEndStatus(status: EndStatus)
        }
        class ChessEngine {
            -perks: PerkSystem
            +createInitialState(playerColor, perks, score, round): GameState
            +getLegalMoves(state: GameState, from: Pos): Pos[]
            +applyMove(state: GameState, move: Move): MoveResult
            +checkEndStatus(state: GameState): EndStatus
            +isKingInCheck(state: GameState, color: Color): boolean
            -getPseudoLegalMoves(state: GameState, from: Pos): Pos[]
            -computePositionHash(state: GameState): string
        }
        class PerkSystem {
            -registry: Record~string, PerkDef~
            +getPerk(id: string): PerkDef
            +getAllPerks(): PerkDef[]
            +drawThreePerks(capturedType: PieceType, ownedIds: string[]): PerkDef[]
            +modifyMoves(state: GameState, piece: Piece, from: Pos, moves: Pos[]): Pos[]
            +applyAfterMove(state: GameState, move: Move, captured: Piece | null): HookResult
            +applyTurnEnd(state: GameState): HookResult
            +activatePerk(state: GameState, perkId: string, target?: Pos): MoveResult
            +encode(perkIds: string[]): string
            +decode(encoded: string): string[]
        }
        class ChessAI {
            <<Web Worker>>
            -engine: ChessEngine
            +findBestMove(state: GameState, depth: number): Move | null
            -alphaBeta(state: GameState, depth: number, alpha: number, beta: number, isMax: boolean, aiColor: Color): number
            -evaluate(state: GameState, aiColor: Color): number
        }
    }

    namespace ServicesAndBackend {
        class UserAndSettingsStore {
            -user: UserProfile | null
            -settings: UserSettings
            -api: ApiClient
            +initSession(): Promise~void~
            +registerOrUpdateName(name: string): Promise~void~
            +transferAccount(code: string): Promise~void~
            +updateSettings(patch: Partial~UserSettings~)
            +markTutorialSeen()
            +validateName(name: string): ValidationResult
        }
        class ApiClient {
            -baseUrl: string
            +createUser(name?: string): Promise~UserProfile~
            +updateUserName(userId: number, name: string): Promise~void~
            +transferUser(transferCode: string): Promise~UserProfile~
            +saveScore(payload: ScoreSubmitRequest): Promise~ScoreSubmitResponse~
            +getRanking(userId: number): Promise~RankingData~
            -request(path: string, options?: RequestInit): Promise~any~
        }
        class WorkerAPI {
            <<Cloudflare Workers + D1>>
            +POST /api/users
            +PATCH /api/users/:id/name
            +POST /api/users/transfer
            +POST /api/scores
            +GET /api/rankings
        }
    }

    ReactUI --> GameController
    ReactUI --> UserAndSettingsStore
    GameScene --> GameController
    GameController --> ChessEngine
    GameController --> PerkSystem
    GameController ..> ChessAI : postMessage
    GameController --> ApiClient
    ChessEngine --> PerkSystem
    ChessAI --> ChessEngine
    UserAndSettingsStore --> ApiClient
    ApiClient ..> WorkerAPI : HTTPS / JSON

```

---

## 3. 共通データ型定義（`src/game/types.ts`）

すべての層で共有するデータ構造。メソッドを持たないプレーンな型として定義する。

```typescript
export type Color = 'white' | 'black';
export type PieceType = 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen' | 'king';
export type PerkTier = 'common' | 'rare' | 'epic';
export type ColorBlindMode = 'none' | 'protanopia' | 'deuteranopia' | 'invert' | 'sepia';

export type GamePhase =
  | 'IDLE'                  // タイトル・非プレイ中
  | 'SELECT_COLOR'          // 先攻後攻選択中
  | 'PLAYER_TURN'           // プレイヤーの駒・移動先選択待ち
  | 'PROMOTION_SELECT'      // ポーンのプロモーション選択待ち
  | 'PERK_SELECT'           // パーク3択（リロール含む）待ち
  | 'ACTIVE_PERK_TARGET'    // アクティブパークの対象マス選択待ち
  | 'ANIMATING'             // Phaser演出再生中（入力ロック）
  | 'AI_THINKING'           // AI探索中（入力ロック）
  | 'ROUND_CLEAR'           // 勝利ポップアップ表示・次ラウンド遷移待ち
  | 'GAME_OVER';            // 敗北・引き分け・リザイン（リザルト画面）

export type EndStatus =
  | { status: 'playing'; isCheck: boolean }
  | { status: 'checkmate'; winner: Color }
  | { status: 'stalemate' }
  | { status: 'draw_repetition' }
  | { status: 'draw_fifty_move' }
  | { status: 'king_destroyed'; winner: Color | 'draw' };

export interface Pos {
  x: number; // 0〜7 (a〜h)
  y: number; // 0〜7 (0:黒側最奥, 7:白側最奥)
}

export interface Move {
  from: Pos;
  to: Pos;
  promotion?: PieceType;
}

export interface Piece {
  id: string;               // スプライト追跡用の一意ID (例: "w-pawn-1")
  type: PieceType;
  color: Color;
  hasMoved: boolean;
  // パーク用の拡張状態（未使用時はundefined）
  shield?: number;          // シールド残数
  frozenTurns?: number;     // 凍結残りターン
  bombTurns?: number;       // 爆弾兵カウントダウン
  tempTurns?: number;       // 一時駒の消滅カウントダウン
  idleTurns?: number;       // 不動ターン数
}

export interface Square {
  piece: Piece | null;
  tileEffect?: {
    type: 'mine' | 'blocked' | 'territory';
    owner?: Color;
  };
}

export interface GameState {
  board: Square[][];        // 8x8盤面
  turn: Color;
  playerColor: Color;
  round: number;            // 現在のループ数（1始まり）
  score: number;            // 累計スコア
  rerollsLeft: number;      // 当該試合の残りリロール回数（初期3）
  activePerks: string[];    // プレイヤー取得済みパークID一覧
  enemyPerks: string[];     // ラウンド進行に応じた敵パークID一覧（任意）
  // --- 標準チェス特殊ルール用 ---
  enPassantTarget: Pos | null;
  halfMoveClock: number;                  // 50手ルール（100半手でドロー）
  positionHistory: Record<string, number>; // 同形三複カウント用
}

export type GameEvent =
  | { type: 'MOVE'; pieceId: string; from: Pos; to: Pos }
  | { type: 'CAPTURE'; pieceId: string; at: Pos; scoreAdded: number }
  | { type: 'PROMOTE'; pieceId: string; newType: PieceType; at: Pos }
  | { type: 'CASTLE'; rookId: string; from: Pos; to: Pos }
  | { type: 'EFFECT'; kind: 'explosion' | 'freeze' | 'shield_break' | 'mine'; area: Pos[] }
  | { type: 'POPUP'; kind: 'check' | 'checkmate' | 'stalemate' | 'draw' | 'resign' | 'win' | 'lose' };

export interface MoveResult {
  nextState: GameState;
  events: GameEvent[];
  capturedPiece: Piece | null;
  needsPromotion: boolean;
}

export interface PerkDef {
  id: string;
  code: number;             // Base64圧縮用の数値ID (0〜255)
  name: string;
  description: string;
  tier: PerkTier;
  isActive: boolean;        // trueなら固有UIから能動発動するパーク
  needsTarget?: boolean;    // 発動時に盤面マス指定が必要か
  stackable: boolean;       // 重複取得を許可するか
  // フック関数（該当する処理だけ実装する）
  modifyMoves?: (state: GameState, piece: Piece, from: Pos, moves: Pos[]) => Pos[];
  onAfterMove?: (state: GameState, move: Move, captured: Piece | null) => GameEvent[];
  onTurnEnd?: (state: GameState) => GameEvent[];
  onActivate?: (state: GameState, target?: Pos) => GameEvent[];
}

export interface UserProfile {
  userId: number;
  userName: string;
  transferCode: string;     // 8文字のランダム引き継ぎコード
  highScore: number;
}

export interface UserSettings {
  colorBlindMode: ColorBlindMode;
  soundEnabled: boolean;
  tutorialSeen: boolean;
}

export interface RankingEntry {
  rank: number;
  userName: string;
  score: number;
  perks: string[];
  createdAt: string;
}

export interface RankingData {
  topThree: RankingEntry[];
  myBest: RankingEntry | null;
}

export interface AppError {
  code: 'INVALID_INPUT' | 'INAPPROPRIATE_NAME' | 'SERVER_ERROR' | 'DB_ERROR' | 'INVALID_TRANSFER_CODE';
  message: string;
}

```

---

## 4. クラス・モジュール詳細仕様

### 4.1 `ChessEngine`（`src/game/ChessEngine.ts`）

**責務**：フレームワーク非依存の純粋なチェスルール計算エンジン。すべてのメソッドは引数 `state` を破壊せず、新しい `GameState` を返す。

| メソッド | 引数 | 戻り値 | 処理内容 |
| --- | --- | --- | --- |
| `createInitialState` | `playerColor: Color`, `perks: string[]`, `score: number`, `round: number` | `GameState` | 8×8の初期配置を作成。`rerollsLeft = 3`、`halfMoveClock = 0`、初期盤面ハッシュを `positionHistory` に登録。 |
| `getLegalMoves` | `state: GameState`, `from: Pos` | `Pos[]` | 1) `getPseudoLegalMoves` で基本移動先を取得。<br>

<br>2) `PerkSystem.modifyMoves` でパーク効果を適用。<br>

<br>3) キャスリング・アンパッサン候補を追加。<br>

<br>4) 各候補を仮想実行し、`isKingInCheck` が `false` の手のみ残す。

 |
| `applyMove` | `state: GameState`, `move: Move` | `MoveResult` | 1) `structuredClone(state)` で盤面複製。<br>

<br>2) 駒移動・捕獲（アンパッサン含む）・キャスリング時のルーク移動を実行。<br>

<br>3) スコア加算（P:1, B/N:3, R:5, Q:7, K:10）。<br>

<br>4) `PerkSystem.applyAfterMove`・`applyTurnEnd` を適用。<br>

<br>5) `enPassantTarget`・`halfMoveClock`・`positionHistory`・`turn` を更新。<br>

<br>6) ポーン最奥到達かつ `move.promotion` 未指定なら `needsPromotion = true` を返す。 |
| `checkEndStatus` | `state: GameState` | `EndStatus` | 1) 盤上のキング生存数を確認（爆破等で消滅していれば `king_destroyed`）。<br>

<br>2) `halfMoveClock >= 100` なら `draw_fifty_move`。<br>

<br>3) 現在ハッシュの出現回数 `>= 3` なら `draw_repetition`。<br>

<br>4) 手番側の全合法手数が0なら、`isKingInCheck` に応じて `checkmate` または `stalemate` を返す。

 |
| `isKingInCheck` | `state: GameState`, `color: Color` | `boolean` | 指定陣営のキング座標に対し、相手全駒の擬似合法手（パーク補正込み）が到達するかを判定。

 |
| `getPseudoLegalMoves` | `state: GameState`, `from: Pos` | `Pos[]` | 凍結中の駒は空配列。基本6駒のステップ/スライド移動を生成し、封鎖マス・敵陣地マスを除外。

 |
| `computePositionHash` | `state: GameState` | `string` | 駒配置＋手番を連結した簡易文字列ハッシュを生成（同形三複判定用）。 |

---

### 4.2 `PerkSystem`（`src/game/PerkSystem.ts`）

**責務**：パークの定義辞書、駒価値に応じたランダム3択抽選、ルールフック適用、およびDB保存用の圧縮・復元。

| メソッド | 引数 | 戻り値 | 処理内容 |
| --- | --- | --- | --- |
| `drawThreePerks` | `capturedType: PieceType`, `ownedIds: string[]` | `PerkDef[]` | 捕獲駒の価値からティアを決定（P: common, B/N: common〜rare, R/Q: rare〜epic）。`stackable: false` の取得済みパークを除外し、重複なく最大3件ランダム選出する。 |
| `modifyMoves` | `state`, `piece`, `from`, `moves` | `Pos[]` | 該当陣営の `activePerks` を順に走査し、`perk.modifyMoves` が定義されていれば `moves` を変換して返す。

 |
| `applyAfterMove` | `state`, `move`, `captured` | `GameEvent[]` | 移動・捕獲直後のパーク効果（シールド消費、周囲凍結、ナイト追加移動、クリティカル等）を `state` へ反映し、演出用 `GameEvent[]` を返す。 |
| `applyTurnEnd` | `state` | `GameEvent[]` | ターン終了時のカウントダウン更新（爆弾爆発、一時クイーン消滅、凍結ターン減少、不動ターン加算）を処理。 |
| `activatePerk` | `state`, `perkId`, `target?: Pos` | `MoveResult` | アクティブ発動型パーク（地雷設置、マス封鎖、ネクロマンサー等）を実行し、使用済みフラグ・盤面・イベントを返す。 |
| `encode` | `perkIds: string[]` | `string` | 各パークの数値ID（`code: 0〜255`）を `Uint8Array` に変換し、Base64文字列へ圧縮（D1の128文字制限に収める）。 |
| `decode` | `encoded: string` | `string[]` | Base64文字列を `Uint8Array` に戻し、パークID配列へ復元（ランキング表示用）。 |

---

### 4.3 `GameController`（`src/game/GameController.ts`）

**責務**：ゲーム進行の唯一の司令塔（FSM）。PhaserとReactの双方から操作を受け付け、状態変更時に登録リスナーへ通知する。

| プロパティ / メソッド | 型 / 引数 | 戻り値 | 処理内容 |
| --- | --- | --- | --- |
| `state` / `phase` | `GameState` / `GamePhase` | — | 現在の盤面状態と進行フェーズ。`ANIMATING` / `AI_THINKING` 中の盤面入力はすべて無視する。 |
| `subscribe` | `listener: (snapshot) => void` | `() => void` | React UIおよび `GameScene` が状態変化・演出イベントを受け取るための購読登録。解除関数を返す。 |
| `startRun` | `playerColor: Color` | `void` | ラウンド1・スコア0・パーク空で初期化。プレイヤーが黒（後攻）の場合は即座に `runAITurn()` を開始。 |
| `clickSquare` | `pos: Pos` | `void` | **フェーズ別分岐**：<br>

<br>・`PLAYER_TURN`：自駒クリックなら選択＆`legalMoves`更新。合法手マスクリックなら `executePlayerMove` へ。<br>

<br>・`ACTIVE_PERK_TARGET`：対象マスを確定して `PerkSystem.activatePerk` を実行。 |
| `choosePromotion` | `type: PieceType` | `void` | 保留中の `pendingPromoMove` に `promotion: type` をセットし、移動処理を完了させる。 |
| `choosePerk` | `perkId: string` | `void` | 選択されたパークを `state.activePerks` へ追加し、フェーズを進めて `runAITurn()` を開始。 |
| `rerollPerks` | なし | `void` | `rerollsLeft > 0` なら1減算し、`PerkSystem.drawThreePerks` で3択を再抽選して通知。 |
| `startActivePerk` | `perkId: string` | `void` | `PLAYER_TURN` 中のみ有効。対象指定が不要なら即時発動、必要なら `phase = 'ACTIVE_PERK_TARGET'` に遷移。 |
| `resign` | なし | `void` | 思考中のAI Workerをキャンセルし、敗北ポップアップ通知後にスコアをDB送信、`phase = 'GAME_OVER'` へ遷移。 |
| `executePlayerMove` | `from: Pos`, `to: Pos`, `promo?: PieceType` | `Promise<void>` | 1) `ChessEngine.applyMove` 実行。<br>

<br>2) `needsPromotion` なら `PROMOTION_SELECT` で一時停止。<br>

<br>3) `phase = 'ANIMATING'` にしてPhaser演出完了を待機。<br>

<br>4) `checkEndStatus` を判定。継続かつ敵駒を捕獲していれば `PERK_SELECT` へ、そうでなければ `runAITurn()` へ。 |
| `runAITurn` | なし | `Promise<void>` | `phase = 'AI_THINKING'` に遷移し、ラウンドに応じた探索深度（例：Round 1は深さ2、Round 2以降は深さ3）で `aiWorker` に計算依頼。結果を受け取り盤面更新・演出再生・終了判定を行う。 |
| `handleEndStatus` | `status: EndStatus` | `Promise<void>` | ・プレイヤー勝利：`ROUND_CLEAR` 表示後、`activePerks` と `score` を引き継いで `round + 1` の新規盤面でループ再開。<br>

<br>・敗北／引き分け：`PerkSystem.encode` で圧縮し `ApiClient.saveScore` を呼んで `GAME_OVER`（リザルト画面）へ遷移。 |

---

### 4.4 `ChessAI`（`src/game/ai.worker.ts`）

**責務**：UIスレッドをブロックせずに敵AIの次の一手を計算するWeb Worker。

| メソッド | 引数 | 戻り値 | 処理内容 |
| --- | --- | --- | --- |
| `onmessage` | `{ state: GameState, depth: number }` | `postMessage(Move | null)` | メインスレッドからの依頼を受け、`findBestMove` を実行して結果を返す。 |
| `findBestMove` | `state: GameState`, `depth: number` | `Move | null` | すべての合法手を列挙し、駒を取る手を優先並べ替え（Move Ordering）した上で `alphaBeta` を呼び出す。探索時間が上限（例：3秒）を超えた場合はその時点の最善手を返す。 |
| `alphaBeta` | `state`, `depth`, `alpha`, `beta`, `isMax`, `aiColor` | `number` | α-β枝刈り付きミニマックス探索。`depth === 0` または終了状態なら `evaluate` を返す。 |
| `evaluate` | `state: GameState`, `aiColor: Color` | `number` | 駒価値合計（自陣−敵陣）＋盤面中央ボーナス＋特殊状態評価（凍結は減点、シールドは加点）を合算。 |

---

### 4.5 `GameScene`（`src/phaser/GameScene.ts`）

**責務**：チェス盤・駒・ハイライト・演出・効果音の描画専用クラス。ゲームルール判定は一切持たない。

| メソッド | 引数 | 戻り値 | 処理内容 |
| --- | --- | --- | --- |
| `preload` | なし | `void` | 8×8 / 16×16のピクセルアートスプライトシート（盤面・駒6種×白黒・アイコン・エフェクト）とSEを読み込む。 |
| `create` | なし | `void` | 盤面グリッド（例：16×16×4倍＝1マス64×64px、全体512×512px）を描画し、クリックイベントと `GameController.subscribe` を接続。 |
| `syncBoard` | `state: GameState` | `void` | `Piece.id` をキーにスプライトの生成・削除・状態バッジ（シールド、凍結、爆弾残りターン）およびマス効果（地雷・封鎖・陣地）の表示を同期。 |
| `showHighlights` | `positions: Pos[]` | `void` | 選択中マスと `legalMoves`（またはアクティブパーク対象候補マス）をハイライト描画。 |
| `playEvents` | `events: GameEvent[]` | `Promise<void>` | `GameEvent` 配列を順に `await` で再生（駒のTween移動、捕獲フェード、爆発/凍結パーティクル、設定ON時のみSE再生）。完了時にPromiseを解決して `GameController` の入力ロックを解除。 |
| `handlePointerDown` | `pointer: Phaser.Input.Pointer` | `void` | クリック座標を盤面座標 `(x, y)`（黒選択時は盤面反転を考慮）へ変換し、`controller.clickSquare({ x, y })` を呼ぶ。 |

---

### 4.6 `ReactUI`（`src/ui/`）

**責務**：Phaser盤面以外のすべての画面・モーダル・テキスト入力・全体フィルター管理。

| コンポーネント | 対応機能（基本設計書） | 主な責務 |
| --- | --- | --- |
| `App` | 全体制御 / 8-1 | `UserSettings.colorBlindMode` に応じたCSS/SVGフィルターをルート要素に適用。画面状態に応じて `HomeScreen` / ゲーム画面（`GameScene`＋HUD）/ `ResultScreen` を切り替え。 |
| `HomeScreen` | 1-1〜1-3 | タイトルロゴ、ゲームスタート、ランキング、設定、パーク一覧、ライセンス表示ボタン。 |
| `OpeningModal` | 2-1〜2-4, 8-5 | 初回起動時のユーザー名登録（2回目以降はスキップ）およびチュートリアル表示（スキップ可、設定から再表示可）。 |
| `GameHUD` / `ActivePerkBar` | 3-13, 3-14, 3-19 | 現在のラウンド・スコア・手番表示、リザインボタン、所持パーク一覧、アクティブパーク発動ボタン、チェック/終了イベントポップアップ。 |
| `PerkSelectModal` | 3-17, 5-3〜5-5 | 選出されたパーク3択の表示・選択、リロールボタン（残り回数表示）。 |
| `PromotionModal` | 3-8, 3-9 | プロモーション先（クイーン・ルーク・ビショップ・ナイト）の4択表示。 |
| `ResultScreen` | 6-1〜6-4 | 勝敗・最終スコア・ハイスコア更新バッジ・上位3位＆自身のハイスコア表示、ホームへ戻るボタン。 |
| `RankingModal` | 7-1, 7-2 | データベース上位3位と自身のハイスコア・順位、各記録の取得パーク（デコード表示）。 |
| `SettingsModal` | 8-1〜8-5 | 色覚設定切替、SE ON/OFF、引き継ぎコード表示＆入力、ユーザー名更新、チュートリアル再表示。 |
| `ErrorDialog` | 9-1〜9-5 | 不正入力・不適切ワード・サーバー接続エラー・DBエラー・存在しない引き継ぎIDの統一エラー表示。 |

---

### 4.7 `UserAndSettingsStore` & `ApiClient`（`src/services/`）

**責務**：ユーザー識別・設定の永続化（LocalStorage）、入力バリデーション（Jev含む）、およびWorkers APIとの通信。

| クラス | メソッド | 処理内容 |
| --- | --- | --- |
| `UserAndSettingsStore` | `initSession()` | LocalStorageから `userId` / `transferCode` / `settings` を復元。未登録なら `ApiClient.createUser()` でデフォルト名（`user-XXXX`）のユーザーを発行して保存。 |
| `UserAndSettingsStore` | `validateName(name)` | 文字数（1〜16文字）、スクリプト文字・制御文字の拒否（機能9-1）、および **Jev** による不適切ワードチェック（機能9-2）を実施。 |
| `UserAndSettingsStore` | `registerOrUpdateName(name)` | `validateName` 通過後、`ApiClient.updateUserName` を呼び出しローカル状態も更新。 |
| `UserAndSettingsStore` | `transferAccount(code)` | 8桁の引き継ぎコード形式をチェックし、`ApiClient.transferUser(code)` 成功時にLocalStorageを新しいユーザー情報で上書き。 |
| `ApiClient` | `request(path, options)` | `fetch` 実行時のネットワーク断・タイムアウトを `SERVER_ERROR`、503/DB例外レスポンスを `DB_ERROR`、404（引き継ぎ失敗）を `INVALID_TRANSFER_CODE` の `AppError` へ変換してスロー。 |

---

### 4.8 `WorkerAPI`（`worker/src/index.ts` & `worker/schema.sql`）

**責務**：Cloudflare Workers（Hono）上で動作する軽量REST APIとD1データベースアクセス。すべてのSQLはプリペアドステートメント（`.bind()`）を使用し、SQLインジェクションを防止する。

#### D1 テーブル定義（`schema.sql`）

```sql
CREATE TABLE IF NOT EXISTS users (
  user_id       INTEGER PRIMARY KEY AUTOINCREMENT,
  user_name     TEXT NOT NULL,
  transfer_code TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS scores (
  score_id       INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id        INTEGER NOT NULL,
  score          INTEGER NOT NULL,
  acquired_perks TEXT NOT NULL,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(user_id)
);

CREATE INDEX IF NOT EXISTS idx_scores_rank ON scores (score DESC, created_at ASC);

```

#### APIエンドポイント一覧

| メソッド & パス | リクエスト | レスポンス | 処理概要 |
| --- | --- | --- | --- |
| `POST /api/users` | `{ userName?: string }` | `{ userId, userName, transferCode, highScore: 0 }` | ランダム8桁の `transfer_code` を生成して `users` にINSERT。名前未指定時は `user-{userId}` を設定。 |
| `PATCH /api/users/:id/name` | `{ userName: string }` | `{ ok: true }` | サーバー側でも文字数・不正文字・NGワードを再検証し、`users.user_name` をUPDATE。 |
| `POST /api/users/transfer` | `{ transferCode: string }` | `{ userId, userName, transferCode, highScore }` | `transfer_code` で検索。該当なしなら `404 (INVALID_TRANSFER_CODE)` を返す。 |
| `POST /api/scores` | `{ userId, score, acquiredPerks }` | `{ isNewHighScore, ranking: RankingData }` | 既存ハイスコアと比較後、`scores` へINSERT。最新の上位3位と自身の順位をまとめて返す。 |
| `GET /api/rankings` | Query: `?userId=...` | `RankingData` | 上位3位の記録（`users` とJOIN）および、指定 `userId` の最高スコア記録と全体順位（`COUNT(*) + 1`）を返す。 |

---

## 5. 主要処理シーケンス（1手の実行〜パーク選択〜AIターン）

```mermaid
sequenceDiagram
    actor Player
    participant Scene as GameScene (Phaser)
    participant UI as ReactUI
    participant Ctrl as GameController
    participant Engine as ChessEngine / PerkSystem
    participant AI as ChessAI (Worker)

    Player->>Scene: マスをクリック
    Scene->>Ctrl: clickSquare(pos)
    Ctrl->>Engine: applyMove(state, move)
    Engine-->>Ctrl: MoveResult (nextState, events, capturedPiece)

    Ctrl->>Scene: playEvents(events) [phase: ANIMATING]
    Scene-->>Ctrl: 演出完了

    alt 敵の駒を捕獲 かつ 試合継続
        Ctrl->>Engine: drawThreePerks(capturedPiece.type, activePerks)
        Engine-->>Ctrl: PerkDef[3]
        Ctrl->>UI: パーク選択モーダル表示 [phase: PERK_SELECT]
        Player->>UI: パークを1つ選択（またはリロール）
        UI->>Ctrl: choosePerk(perkId)
    end

    Ctrl->>AI: postMessage({ state, depth }) [phase: AI_THINKING]
    AI-->>Ctrl: bestMove
    Ctrl->>Engine: applyMove(state, bestMove)
    Engine-->>Ctrl: MoveResult
    Ctrl->>Scene: playEvents(events) [phase: ANIMATING]
    Scene-->>Ctrl: 演出完了

    Ctrl->>Engine: checkEndStatus(state)
    alt 継続
        Ctrl->>Scene: syncBoard(state) [phase: PLAYER_TURN]
    else 勝利（チェックメイト等）
        Ctrl->>Ctrl: パーク・スコア引継ぎで round+1 へループ
    else 敗北・引き分け
        Ctrl->>UI: スコア保存API実行 → リザルト画面表示 [phase: GAME_OVER]
    end

```

---

この詳細クラス設計書をベースに、メンバー全員の実装を即座にスタートできる「`src/game/types.ts`・`ChessEngine.ts` の初期実装テンプレート」**または**「`worker/src/index.ts`（Hono + D1）の実装コード」を作成しましょうか？