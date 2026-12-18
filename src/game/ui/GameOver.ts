import { Scene } from 'phaser';
import { EventBus } from '../EventBus';
import { PixelButton } from './components/PixelButton';
import { PixelFrame } from './components/PixelFrame';
import { PALETTE, PALETTE_HEX, SCREEN, makeTextStyle } from './theme';

interface IGameOverData
{
    round?: number;
    score?: number;
    winner?: 'white' | 'black' | 'draw' | null;
}

export class GameOver extends Scene
{
    constructor ()
    {
        super('GameOver');
    }

    create (data: IGameOverData = {})
    {
        this.cameras.main.setBackgroundColor(PALETTE.darkest);

        new PixelFrame(this, {
            x: SCREEN.centerX,
            y: SCREEN.centerY,
            width: 520,
            height: 360,
            tileScale: 3,
            tint: PALETTE.darker
        });

        this.add.image(SCREEN.centerX, 268, 'podium').setScale(4);

        const title = data.winner === 'draw' ? 'DRAW' : 'RUN ENDED';
        this.add.text(SCREEN.centerX, 336, title, makeTextStyle(42, PALETTE_HEX.white, { bold: true }))
            .setOrigin(0.5);

        this.add.text(
            SCREEN.centerX,
            396,
            `FLOOR REACHED : ${String(data.round ?? 1).padStart(2, '0')}   •   SCORE : ${data.score ?? 0}`,
            makeTextStyle(16, PALETTE_HEX.light)
        ).setOrigin(0.5);

        new PixelButton(this, {
            x: SCREEN.centerX - 100,
            y: 482,
            width: 180,
            height: 54,
            label: 'RETRY',
            iconKey: 'CrossSowrd',
            iconScale: 2,
            fontSize: 18,
            onClick: () => this.scene.start('Game')
        });

        new PixelButton(this, {
            x: SCREEN.centerX + 100,
            y: 482,
            width: 180,
            height: 54,
            label: 'HOME',
            iconKey: 'home',
            iconScale: 2,
            fontSize: 18,
            onClick: () => this.scene.start('MainMenu')
        });

        EventBus.emit('current-scene-ready', this);
    }

    public changeScene (): void
    {
        this.scene.start('MainMenu');
    }
}
