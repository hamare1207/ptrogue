import { Scene } from 'phaser';

export class Boot extends Scene
{
    constructor ()
    {
        super('Boot');
    }

    preload ()
    {
        //  Boot Scene loads minimal assets needed for Preloader
    }

    create ()
    {
        this.scene.start('Preloader');
    }
}
