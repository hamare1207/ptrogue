export const SCREEN = {
    width: 1024,
    height: 768,
    centerX: 512,
    centerY: 384
} as const;

export const PALETTE = {
    black: 0x000000,
    darkest: 0x242424,
    darker: 0x494949,
    mid: 0x6d6d6d,
    lightMid: 0x929292,
    light: 0xb6b6b6,
    white: 0xdbdbdb
} as const;

export const PALETTE_HEX = {
    black: '#000000',
    darkest: '#242424',
    darker: '#494949',
    mid: '#6d6d6d',
    lightMid: '#929292',
    light: '#b6b6b6',
    white: '#dbdbdb'
} as const;

const FONT_FAMILY = '"Courier New", monospace';

export function makeTextStyle (
    size: number,
    color: string = PALETTE_HEX.white,
    options?: { bold?: boolean; align?: string; lineSpacing?: number }
): Phaser.Types.GameObjects.Text.TextStyle
{
    return {
        fontFamily: FONT_FAMILY,
        fontSize: `${size}px`,
        fontStyle: options?.bold ? 'bold' : 'normal',
        color,
        align: options?.align,
        lineSpacing: options?.lineSpacing
    };
}
