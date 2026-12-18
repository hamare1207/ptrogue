import { Boot } from './ui/Boot';
import { GameOver } from './ui/GameOver';
import { Game as MainGame } from './ui/Game';
import { MainMenu } from './ui/MainMenu';
import { Preloader } from './ui/Preloader';
import { PALETTE_HEX, SCREEN } from './ui/theme';
import { AUTO, Game } from 'phaser';

const config: Phaser.Types.Core.GameConfig = {
    type: AUTO,
    width: SCREEN.width,
    height: SCREEN.height,
    parent: 'game-container',
    backgroundColor: PALETTE_HEX.darkest,
    pixelArt: true,
    roundPixels: true,
    scene: [
        Boot,
        Preloader,
        MainMenu,
        MainGame,
        GameOver
    ]
};

const StartGame = (parent: string) => {

    return new Game({ ...config, parent });

}

export default StartGame;
