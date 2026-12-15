import type { IPerk } from './types.ts';

export type PerkTier = 'common' | 'rare' | 'epic';

export interface IPerkDefinition extends IPerk
{
    code: number;
    tier: PerkTier;
    stackable: boolean;
    isActive: boolean;
    needsTarget: boolean;
}

/**
 * パーク定義辞書（正本）。
 * 効果ロジックは src/game/logic/perks.ts 側で id ごとに実装する。
 */
export const PERK_CATALOG: readonly IPerkDefinition[] = [
    {
        id: 'swift-pawn',
        code: 1,
        name: 'SWIFT PAWN',
        description: 'Pawns may always advance 2 squares if the path is clear.',
        scope: 'side',
        tags: ['offense', 'mobility'],
        tier: 'common',
        stackable: false,
        isActive: false,
        needsTarget: false
    },
    {
        id: 'flank-step',
        code: 2,
        name: 'FLANK STEP',
        description: 'Pawns can move 1 square diagonally forward even without capturing.',
        scope: 'side',
        tags: ['mobility'],
        tier: 'common',
        stackable: false,
        isActive: false,
        needsTarget: false
    },
    {
        id: 'iron-shield',
        code: 3,
        name: 'IRON SHIELD',
        description: 'Your non-king pieces survive their first capture attempt.',
        scope: 'side',
        tags: ['defense'],
        tier: 'rare',
        stackable: false,
        isActive: false,
        needsTarget: false
    },
    {
        id: 'bloodlust',
        code: 4,
        name: 'BLOODLUST',
        description: 'Capturing an enemy piece grants 1 extra turn.',
        scope: 'side',
        tags: ['offense', 'tempo'],
        tier: 'epic',
        stackable: false,
        isActive: false,
        needsTarget: false
    },
    {
        id: 'phantom-knight',
        code: 5,
        name: 'PHANTOM KNIGHT',
        description: 'Knights may also step 1 square orthogonally.',
        scope: 'side',
        tags: ['mobility'],
        tier: 'rare',
        stackable: false,
        isActive: false,
        needsTarget: false
    },
    {
        id: 'forbidden-square',
        code: 6,
        name: 'FORBIDDEN TILE',
        description: 'Seal an empty square so enemy pieces cannot land on it.',
        scope: 'square',
        tags: ['terrain', 'defense'],
        tier: 'rare',
        stackable: true,
        isActive: true,
        needsTarget: true
    },
    {
        id: 'frost-capture',
        code: 7,
        name: 'FROST TOUCH',
        description: 'Capturing freezes adjacent enemy pieces for 1 turn.',
        scope: 'side',
        tags: ['control'],
        tier: 'epic',
        stackable: false,
        isActive: false,
        needsTarget: false
    },
    {
        id: 'royal-stride',
        code: 8,
        name: 'ROYAL STRIDE',
        description: 'Your King may move up to 2 squares orthogonally.',
        scope: 'side',
        tags: ['mobility', 'defense'],
        tier: 'common',
        stackable: false,
        isActive: false,
        needsTarget: false
    }
];

const PERK_MAP: ReadonlyMap<string, IPerkDefinition> = new Map(
    PERK_CATALOG.map((p) => [p.id, p])
);

const PERK_BY_CODE: ReadonlyMap<number, IPerkDefinition> = new Map(
    PERK_CATALOG.map((p) => [p.code, p])
);

export function getPerkDefinition (id: string): IPerkDefinition | undefined
{
    return PERK_MAP.get(id);
}

export function getPerkByCode (code: number): IPerkDefinition | undefined
{
    return PERK_BY_CODE.get(code);
}
