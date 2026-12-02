import { Boot } from './ui/Boot';
import { GameOver } from './ui/GameOver';
import { Game as MainGame } from './ui/Game';
import { MainMenu } from './ui/MainMenu';
import { AUTO, Game } from 'phaser';
import { Preloader } from './ui/Preloader';

//  Find out more information about the Game Config at:
//  https://docs.phaser.io/api-documentation/typedef/types-core#gameconfig
const config: Phaser.Types.Core.GameConfig = {
    type: AUTO,
    width: 1024,
    height: 768,
    parent: 'game-container',
    backgroundColor: '#028af8',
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
