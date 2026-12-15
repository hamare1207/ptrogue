# UI 接続テンプレート

## 方針

`GameController` をゲーム進行の唯一の入口として使い、UI は次の二つだけを担当します。

1. プレイヤーの操作をコントローラーのメソッドに変換する。
2. `IGameSnapshot` を受け取り、画面をスナップショットに合わせて描画する。

盤面ルールや手番、AI、パークの処理を UI 側に複製しないでください。これにより Phaser 以外の UI でも同じゲームロジックを利用できます。

## 最小の接続例

```ts
import { GameController, type IGameSnapshot } from '../game/logic/controller.ts';
import { toPosition } from '../game/logic/state.ts';

class GameUiAdapter
{
    private readonly controller = new GameController({ aiDelayMs: 300 });
    private unsubscribe: (() => void) | null = null;

    public mount (): void
    {
        this.unsubscribe = this.controller.subscribe((snapshot) => this.render(snapshot));
        this.controller.startRun('white');
    }

    public onSquarePressed (file: number, rankFromBottom: number): void
    {
        this.controller.clickSquare(toPosition(file, rankFromBottom));
    }

    public onPerkSelected (perkId: string): void
    {
        this.controller.choosePerk(perkId);
    }

    public unmount (): void
    {
        this.unsubscribe?.();
        this.unsubscribe = null;
        this.controller.dispose();
    }

    private render (snapshot: IGameSnapshot): void
    {
        // 盤面・手番・合法手・フェーズ・パークを snapshot から描画する。
        // snapshot.phase に応じて入力を有効化し、選択肢を出す。
        void snapshot;
    }
}
```

`subscribe` は登録直後にも現在のスナップショットを通知します。`mount` では購読してから `startRun` を呼び、画面を破棄するときは購読解除と `dispose` を行ってください。

## 操作と画面の対応

| UI 操作 | コントローラー API |
| --- | --- |
| マスを選ぶ / 移動先を指定 | `clickSquare(position)` |
| 成り先を選ぶ | `choosePromotion(type)` / `cancelPromotion()` |
| パークを選ぶ / 引き直す / スキップ | `choosePerk(id)` / `rerollPerks()` / `skipPerk()` |
| アクティブパークを使う / 対象選択をやめる | `startActivePerk(id)` / `cancelActivePerk()` |
| 次のラウンドへ進む / 投了 | `nextRound()` / `resign()` |

画面更新は `IGameSnapshot` の `state`, `phase`, `selectedSquare`, `legalMoves`, `promotionChoices`, `perkChoices`, `activePerkIds` などから行います。入力可能なフェーズも `phase` で判定し、イベントや前回表示した UI をゲーム状態の正本にしないでください。

盤面の `rank` は 0 が 1 段目、7 が 8 段目です。画面上端を 8 段目として描く場合は表示行 `r` を `7 - r` に変換します。既存の Phaser 接続例は [Game.ts](../src/game/ui/Game.ts) と [ChessBoardView.ts](../src/game/ui/components/ChessBoardView.ts) です。
