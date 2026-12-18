import { Scene } from 'phaser';
import { ASSET_KEYS } from './assets';
import { PALETTE, SCREEN } from './theme';

export class Preloader extends Scene
{
    constructor ()
    {
        super('Preloader');
    }

    init ()
    {
        this.cameras.main.setBackgroundColor(PALETTE.darkest);

        this.add.rectangle(SCREEN.centerX, SCREEN.centerY, 468, 32)
            .setStrokeStyle(2, PALETTE.white);

        const bar = this.add.rectangle(SCREEN.centerX - 230, SCREEN.centerY, 4, 28, PALETTE.white)
            .setOrigin(0, 0.5);

        this.load.on('progress', (progress: number) =>
        {
            bar.width = 4 + (460 * progress);
        });
    }

    preload ()
    {
        this.load.setPath('assets');

        for (const key of ASSET_KEYS)
        {
            this.load.image(key, `${key}.png`);
        }
    }

    create ()
    {
        this.scene.start('MainMenu');
    }
}
