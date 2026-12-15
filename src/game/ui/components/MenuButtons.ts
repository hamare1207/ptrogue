import Phaser from "phaser";

/**
 * ボタン生成時に指定する設定
 */
export interface MenuButtonConfig {
    scene: Phaser.Scene;

    x: number;//ｘ座標
    y: number;//ｙ座標

    width: number;//幅
    height: number;//高さ

    text: string;//ボタンテキスト

    backgroundTextureKey: string;//背景の識別キー

    onClick: () => void;//クリック時の動作

    leftIconTextureKey?: string;//左側のアイコン
    rightIconTextureKey?: string;//右側のアイコン
}

/**
 * 汎用メニューボタン
 *
 * 構成
 * Container
 * ├─背景画像
 * ├─左アイコン
 * ├─右アイコン
 * └─テキスト
 */
export default class MenuButton {

    //----------------------------------------
    // ボタン本体コンテナ
    //----------------------------------------
    private buttonContainer: Phaser.GameObjects.Container;

    //----------------------------------------
    // 各オブジェクト
    //----------------------------------------
    private backgroundImage!: Phaser.GameObjects.Image;

    private leftIcon?: Phaser.GameObjects.Image;

    private rightIcon?: Phaser.GameObjects.Image;

    private buttonText!: Phaser.GameObjects.Text;

    /**
     * コンストラクタ
     */
    constructor(config: MenuButtonConfig) {

        //----------------------------------------
        // コンテナ作成
        //----------------------------------------
        this.buttonContainer =
            config.scene.add.container(
                config.x,
                config.y
            );

        //----------------------------------------
        // 背景画像
        //----------------------------------------
        this.backgroundImage =
            config.scene.add.image(
                0,
                0,
                config.backgroundTextureKey
            );

        this.backgroundImage.setDisplaySize(
            config.width,
            config.height
        );

        //----------------------------------------
        // コンテナに背景登録
        //----------------------------------------
        this.buttonContainer.add(
            this.backgroundImage
        );

        //----------------------------------------
        // 左アイコン
        //----------------------------------------
        if (config.leftIconTextureKey) {

            this.leftIcon =
                config.scene.add.image(
                    -(config.width / 2) + 50,
                    0,
                    config.leftIconTextureKey
                );

            this.leftIcon.setDisplaySize(
                40,
                40
            );

            this.buttonContainer.add(
                this.leftIcon
            );
        }

        //----------------------------------------
        // 右アイコン
        //----------------------------------------
        if (config.rightIconTextureKey) {

            this.rightIcon =
                config.scene.add.image(
                    (config.width / 2) - 50,
                    0,
                    config.rightIconTextureKey
                );

            this.rightIcon.setDisplaySize(
                40,
                40
            );

            this.buttonContainer.add(
                this.rightIcon
            );
        }

        //----------------------------------------
        // ボタン文字
        //----------------------------------------
        this.buttonText =
            config.scene.add.text(
                0,
                0,
                config.text,
                {
                    fontSize: "28px",
                    color: "#FFFFFF",
                    fontStyle: "bold"
                }
            )
            .setOrigin(0.5);

        this.buttonContainer.add(
            this.buttonText
        );

        //----------------------------------------
        // クリック判定
        //----------------------------------------
        this.backgroundImage
            .setInteractive({
                useHandCursor: true
            });

        //----------------------------------------
        // マウスオーバー
        //----------------------------------------
        this.backgroundImage.on(
            "pointerover",
            () => {

                this.buttonContainer.setScale(
                    1.05
                );

            }
        );

        //----------------------------------------
        // マウスアウト
        //----------------------------------------
        this.backgroundImage.on(
            "pointerout",
            () => {

                this.buttonContainer.setScale(
                    1
                );

            }
        );

        //----------------------------------------
        // クリック
        //----------------------------------------
        this.backgroundImage.on(
            "pointerdown",
            () => {

                config.onClick();

            }
        );
    }

    /**
     * コンテナ取得
     */
    public getContainer(): Phaser.GameObjects.Container {

        return this.buttonContainer;

    }

    /**
     * 表示・非表示切替
     */
    public setVisible(
        visible: boolean
    ): void {

        this.buttonContainer.setVisible(
            visible
        );

    }

    /**
     * 座標変更
     */
    public setPosition(
        x: number,
        y: number
    ): void {

        this.buttonContainer.setPosition(
            x,
            y
        );

    }

    /**
     * 任意画像を追加
     *
     * ボタン内に画像を増やしたい場合に利用
     */
    public addImage(
        image: Phaser.GameObjects.Image
    ): void {

        this.buttonContainer.add(
            image
        );

    }
}