# ptrogue（Promote To Rogue / =Rogue）設計書

## 1. 設計方針

4人・短期間開発において**「迷わず・競合せず・シンプルに実装できること」**を最優先とする。

1. **UI とロジックの完全分離**
   - `src/game/logic/`・`src/game/data/` は Phaser / React に一切依存しない純粋 TypeScript とする。
   - UI を担当するメンバーとロジックを担当するメンバーが独立して作業・テストできるようにする。
2. **データ指向（DOP）の採用**
   - 盤面・駒・ゲーム状態はクラス継承を行わず、シリアライズ可能なプレーンオブジェクト（`IGameState`）として扱う。
   - 状態複製は `structuredClone` で統一し、AI の先読みや巻き戻しを単純化する。
3. **型定義の一本化**
   - 全層で共有するデータ型は `src/game/data/types.ts` を正本とする。
   - 盤面座標は `IPosition { file: 0..7, rank: 0..7 }`（`rank: 0` = 1段目/白陣、`rank: 7` = 8段目/黒陣）、`board[rank][file]` とする。
4. **コアルール不変・パーク後付け**
   - `IGameState.activePerks` が空のときは 100% 普通のチェスとして動作する。
   - パーク効果は「移動候補の補正」「手適用後のフック」として後から差し込む。

---

## 2. 全体アーキテクチャ

```mermaid
flowchart LR
    UI["① UI層 (Phaser Scenes + 最小限のReact)"]
    CTRL["GameController (進行・入力ロック・通知)"]
    LOGIC["② コアロジック層 (純粋TS: state / moves / perks / ai)"]
    SVC["③ 外部連携層 (LocalStorage / Workers API)"]

    UI -- "操作 (clickSquare, choosePerk...)" --> CTRL
    CTRL -- "状態スナップショット通知" --> UI
    CTRL --> LOGIC
    CTRL --> SVC
```

### ディレクトリ構成

```text
src/
  App.tsx                     # Canvasマウント + 全体CSSフィルター + テキスト入力モーダルのみ
  game/
    data/
      types.ts                # 全層共通の型定義（正本）
      perks.ts                # パーク定義の一覧（Step 3で追加）
    logic/                    # 純粋TypeScript（UI非依存）
      state.ts                # 初期盤面生成・クローン・座標ヘルパー
      moves.ts                # 合法手生成・手の適用・勝敗/引き分け判定
      perks.ts                # パーク抽選・効果フック適用・圧縮/復元（Step 3で追加）
      ai.ts                   # ミニマックス + αβ探索（Step 2で追加）
      controller.ts           # 進行管理（FSM）・ターン制御（Step 2で追加）
    services/                 # 永続化・通信（Step 4で追加）
      settingsStore.ts        # LocalStorage での設定・ユーザー情報保存
      apiClient.ts            # Cloudflare Workers 通信
    ui/                       # Phaser シーン・UIコンポーネント（UI担当が並行実装）
```

---

## 3. 進行管理（`GameController` の状態機械）

UI 側に「今操作してよいか」「AI の番か」を持たせず、`GameController` の `phase` で一元管理する。

| Phase | 内容 | 盤面入力 |
| :--- | :--- | :--- |
| `IDLE` | タイトル・非プレイ中 | 無効 |
| `PLAYER_TURN` | プレイヤーの駒・移動先選択待ち | 有効 |
| `PROMOTION_SELECT` | ポーンの昇格先選択待ち | 無効（モーダルのみ） |
| `PERK_SELECT` | 敵駒捕獲後のパーク3択待ち | 無効（モーダルのみ） |
| `ACTIVE_PERK_TARGET` | アクティブパークの対象マス選択待ち | 有効（対象選択） |
| `ANIMATING` | 演出再生中 | 無効 |
| `AI_THINKING` | AI 思考中 | 無効 |
| `GAME_OVER` | 決着・リザルト表示 | 無効 |

UI は `controller.subscribe(snapshot => ...)` を購読し、受け取った `state` と `phase` に従って盤面やモーダルを描画するだけにする。

---

## 4. チェス & パークの実装ルール

### 4.1 チェスコア（`logic/state.ts`, `logic/moves.ts`）

- すべての関数は引数 `state` を破壊せず、新しいオブジェクトを返す。
- `generateLegalMoves(state, color)` / `getLegalMovesFrom(state, from)`:
  1. 駒種ごとの擬似合法手（ポーンの2マス進み・斜め取り・アンパッサン、キャスリング含む）を生成
  2. パークがある場合は `modifyMoves` フックで候補を補正
  3. 各候補を仮想盤面で実行し、自軍キングが王手（`isKingInCheck`）にならない手のみ残す
- `applyMove(state, move)`:
  1. `structuredClone(state)` した新状態に駒移動・捕獲・昇格・キャスリング・アンパッサンを反映
  2. キャスリング権・`enPassantTarget`・`halfmoveClock`・`fullmoveNumber`・`moveHistory` を更新
  3. 終了判定（チェックメイト / ステイルメイト / 50手ルール / 三手同形 / 戦力不足）を行い `status` を更新

### 4.2 パーク拡張（`data/perks.ts`, `logic/perks.ts`）

- `EntityRef`（`piece` / `square` / `side` / `game`）と `IActivePerk` により、駒・マス・陣営・ゲーム全体のどこにでも効果を付与できる。
- 新しいパークは `data/perks.ts` に定義を 1 エントリ足し、`logic/perks.ts` にフックを実装するだけで追加できる設計にする。

---

## 5. 段階的実装ロードマップ

1. **Step 1（チェスロジック単体完成）**: `data/types.ts`・`logic/state.ts`・`logic/moves.ts` を実装し、単体テストで普通のチェスの全ルールを検証する。
2. **Step 2（1局遊べる接続）**: `logic/controller.ts` と `logic/ai.ts` を実装し、UI と接続する。
3. **Step 3（ローグライク化）**: `data/perks.ts`・`logic/perks.ts`・ラウンド進行（勝敗後のパーク3択と次戦引き継ぎ）を実装する。
4. **Step 4（周辺機能・オンライン）**: LocalStorage 設定保存、色覚フィルター、Cloudflare Workers + D1 ランキング連携を接続する。
