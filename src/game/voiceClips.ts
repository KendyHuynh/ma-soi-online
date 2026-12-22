export type VoiceClipId =
  // Cafe mode (23 clips)
  | 'night_fall'
  | 'guard_wake'
  | 'guard_sleep'
  | 'wolf_wake'
  | 'wolf_wake_double'
  | 'wolf_sleep'
  | 'seer_wake'
  | 'seer_sleep'
  | 'witch_wake'
  | 'witch_sleep'
  | 'role_reveal'
  | 'dawn_peaceful'
  | 'dawn_death'
  | 'hunter_shot'
  | 'last_words'
  | 'discussion_start'
  | 'day_vote'
  | 'day_vote_2round'
  | 'defense_start'
  | 'trial_vote'
  | 'win_wolves'
  | 'win_villagers'
  | 'win_tanner'
  // Rules summary (18 clips)
  | 'rule_intro'
  | 'rule_hidden_pool'
  | 'rule_role_wolf'
  | 'rule_role_wolf_cub'
  | 'rule_role_cursed'
  | 'rule_role_seer'
  | 'rule_role_guard'
  | 'rule_role_hunter'
  | 'rule_role_witch'
  | 'rule_role_tanner'
  | 'rule_role_villager'
  | 'rule_night_flow'
  | 'rule_day_1round'
  | 'rule_day_2round'
  | 'rule_win_villagers'
  | 'rule_win_wolves'
  | 'rule_win_tanner'
  | 'rule_outro';

export interface RuleAudioSegment {
  clipId: VoiceClipId;
  text: string;
}
