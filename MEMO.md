# MEMO — 設計ドキュメント

# うのみにするなよ


## 概要

**ptrogue（Promote To Rogue / =Rogue）** は、普通のチェスをベースにしたローグライクチェス。
まずは普通のチェスとして完成させ、その後パーク（Perk）などのローグライク要素を追加していく。

## 技術スタック

| 項目 | 採用 |
| --- | --- |
| ゲームエンジン | Phaser 4.0.0 |
| UI | React 19（Phaser の外側のメニュー等） |
| ビルド | Vite 6 |
| 言語 | TypeScript（strict） |

開発コマンドは README 参照（`npm run dev` / `npm run build`）。

## ディレクトリ構成

```
src/
  App.tsx / PhaserGame.tsx / main.tsx   … React 側エントリ（Phaser 起動ブリッジ）
  game/
    main.ts                             … Phaser GameConfig（シーン登録）
    EventBus.ts                         … React ⇔ Phaser 間のイベントバス
    data/
      types.ts                          … ゲームの全データ型（後述）
      perks.ts                          … パーク定義の一覧（今後追加）
    logic/                              … ルール・進行ロジック（pure function 群）
      state.ts                          … 初期盤面の生成（今後追加）
      moves.ts                          … 合法手生成・手の適用・勝敗判定（今後追加）
      perks.ts                          … パーク効果の実装（perkId ごと）（今後追加）
      run.ts                            … ローグライクのメタ進行（今後追加）
    ui/                                 … Phaser シーン
      Boot.ts / Preloader.ts            … 起動・アセット読み込み
      MainMenu.ts / Game.ts / GameOver.ts
    assets/edg/                         … ドット絵アセット（駒: Pawn/Knight/...、UI: park-card 等）
```

## データ設計（`src/game/data/types.ts`）

### 基本の型

| 型 | 内容 |
| --- | --- |
| `Color` | `'white' \| 'black'` |
| `PieceType` | `'pawn' \| 'knight' \| 'bishop' \| 'rook' \| 'queen' \| 'king'` |
| `PromotionType` | ポーンのプロモーション先（`pawn`/`king` を除く駒種） |
| `File` / `Rank` / `IPosition` | 盤面座標。file: 0-7 (a-h), rank: 0-7 (1-8) |
| `Board` | `(IPiece \| null)[][]`。`board[rank][file]` でアクセス |
| `IPiece` | `{ id, type, color, hasMoved, data }`。`id` は戦闘間で駒を引き継ぐための一意ID |
| `IPieceSnapshot` | 棋譜用の駒スナップショット（プロモーション等で元の駒が変わっても記録が変わらないよう、`IMove` は参照ではなくスナップショットを持つ） |
| `MoveFlag` | 手の種別。`promotion` と `capture` は併存しうるため `IMove.flags` は**配列** |
| `IMove` | `{ from, to, piece, captured, promotion, flags }` |
| `ICastlingRights` | 両陣営のキングサイド/クイーンサイドの権利 |
| `GameStatus` | `'playing' \| 'check' \| 'checkmate' \| 'stalemate' \| 'draw'` |
| `IGameState` | 盤面・手番・キャスリング権・アンパッサン標的・50手カウンタ・棋譜・`activePerks` 等をまとめたゲーム全体の状態 |

三手同形の判定は `moveHistory` から導出するため、状態には専用フィールドを持たせていない。

### ローグライク拡張のための型

| 型 | 内容 |
| --- | --- |
| `EntityRef` | ゲーム内の何かへの汎用参照。`{ kind: 'piece', id }` / `{ kind: 'square', position }` / `{ kind: 'side', color }` / `{ kind: 'game' }` |
| `IPerk` | パーク定義。`{ id, name, description, scope, tags }`。効果そのものは `logic/perks.ts` に perkId ごとに実装する |
| `PerkScope` | `EntityRef['kind']` と同一（UIへのヒント） |
| `IActivePerk` | 発動中のパーク。`{ perkId, target: EntityRef, data }`。`IGameState.activePerks` に一元管理 |

`IPiece.data` / `IActivePerk.data` / `IGameState.data` は `Record<string, unknown>` の受け口で、パーク固有の調整値などを型を変えずに保持できる。

マスへのパーク（例: 敵のマス使用禁止）:

```ts
{
    perkId: 'forbidden-square',
    target: { kind: 'square', position: { file: 4, rank: 4 } },
    data: { bannedFor: 'black' }
}
```

## ローグライク要素の追加方針

1. **コアルールは不変、パークはクエリ層として差し込む**
   `IGameState.activePerks` が空なら完全に普通のチェスとして動く。
   合法手 = コアチェスルールの手 + パークによる修正（`activePerks` を読むだけ）。
2. **ゲームループ**
   戦闘（`IGameState`）→ 勝利 → パーク選択（3枚から1枚）→ 次の戦闘へ。
   戦闘間で引き継ぐ情報（自軍の駒・体力・所持パーク）は `IRunState` として別途持つ（今後追加）。
3. **パーク効果の分類**
   - 常時（passive）: 射程+1、マス使用禁止など → 合法手生成に組み込む
   - 条件付き（trigger）: 「駒を取ったらもう一手」など → 手適用後のイベントフック
4. **拡張の原則**
   新しいパーク = `data/perks.ts` に `IPerk` を足す + `logic/perks.ts` に効果を書くだけ。型は変更しない。

## 実装の進め方（次のステップ）

1. `logic/state.ts` — 初期盤面の生成（`createInitialState()`）
2. `logic/moves.ts` — 合法手生成 `generateLegalMoves(state, color)`、手の適用 `applyMove(state, move)`、勝敗判定
3. `ui/` — 盤面・駒の描画と操作（クリックで駒選択→移動先ハイライト→手の実行）
4. その後 `data/perks.ts` / `logic/perks.ts` / `logic/run.ts` でローグライク化

## メモ

- 型チェックは `npx tsc --noEmit`
- コーディング規約: Allman ブレース、インターフェイスは `I` 接頭辞、インデントはスペース4つ
- Git は GitHub Flow、コミットメッセージは Semantic Commit Messages（README 参照）
