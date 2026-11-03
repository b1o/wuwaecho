/**
 * Substat icons, one per stat id. Art is from the game files; the pairing is the
 * game's own (BinData/property/propertyindex.json: e.g. Resonance Skill uses
 * `redspeed` and Liberation uses `redskill`). A stat and its % twin share an icon,
 * as they do in game.
 */
const ICON_BY_STAT: Readonly<Record<string, string>> = {
  crit_rate: 'redbaoji',
  crit_dmg: 'redcrit',
  basic_pct: 'redphysics',
  heavy_pct: 'redfoco',
  skill_pct: 'redspeed',
  lib_pct: 'redskill',
  hp: 'greenlife',
  hp_pct: 'greenlife',
  atk: 'redattack',
  atk_pct: 'redattack',
  def: 'greendefense',
  def_pct: 'greendefense',
  energy: 'greenenergy',
};

/** Path of a substat's icon under public/. */
export function statIconSrc(statId: string): string {
  return `icons/stat/${ICON_BY_STAT[statId]}.png`;
}
