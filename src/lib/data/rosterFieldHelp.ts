/**
 * Centralized help text for roster form fields
 * Used by both the tour guide and field tooltips
 */

export const rosterFieldHelp = {
  name: "Give your roster a clear, descriptive name. This will be shown in Discord and on the dashboard. Examples: 'Mining Operation', 'PvP Training Session', 'Community Event'",
  
  description: "Describe what this roster is about. Include important details like objectives, requirements, or what to bring. Max 500 characters.",
  
  location: "Where will this event take place? This should be an in-game location (e.g., 'Stanton System, Crusader, Checkmate')",
  
  tags: "Add tags to categorize this roster (e.g. PVP, MINING, EXPLORATION). Max 10 tags, 20 chars each.",
  
  media: "Optional images (up to 4) for the Discord roster post. Upload PNG, JPG, or WebP up to 5 MB each.",
  
  channel: "Select which Discord channel to post the roster to when linking. If left empty, the roster will be posted to the channel where the /roster link command is used.",
  
  startTime: "When does your event begin? This is when participants should be ready and the event officially starts. Required for regular rosters, optional for templates.",
  
  readyTimeOffset: "How many minutes BEFORE the start time should participants be ready? Default is 30 minutes. Set to 0 to disable ready time. This SHOULD help people prepare, join voice chat, and organize before the event starts...",
  
  rolesIntro: "Roles organize participants into groups (e.g., Tank, Healer, DPS, Mining Team, Escort). Each role has a name, max member limit, and voice channel group.",
  
  roleName: "The name of this role shown to participants. Be specific! Good examples: 'Mining Team', 'Combat Escort', 'Medical Support'.",
  
  maxMembers: "Set the maximum number of people for this role. Use 0 to disable the display. Note: This is a soft recommendation, not a hard cap - users can still join beyond the limit.",
  
  vcGroup:
    "This label is the voice channel group for everyone in this VC group. When the roster starts, sign-ups here are moved into a Discord voice channel named after this group (unless every role shares the same group name, in which case the roster may hide the label). Pick from your server's allowed list if one is configured, or type a custom name. Use the arrows to reorder this group among others, or delete the group with the trash control.",
  moveRoleVcGroup:
    "Place this role under another VC group. Sign-ups stay on the role; voice channel grouping uses the VC group's name.",
  
  requiredRoles:
    "Restrict who can sign up for this role by Discord role. Open the row, search if you have many roles, then tick each Discord role a member must have at least one of to join. Leave empty to allow anyone who can see the roster. (Only shown when this role has no sub-roles; with sub-roles, set requirements per sub-role instead.)",
  
  template: "Templates are reusable roster blueprints. They don't need a start time and can be used to quickly create multiple similar events.",
  
  recurrence: "Automatically create and post new roster instances based on a schedule (e.g., every Sunday at 7:30 PM)",
  
  allowOverflow: "When enabled, if this role becomes full, additional overflow roles will be automatically created. Each overflow role has the same capacity as the base role. Useful for large events where you need multiple groups of the same role.",
  
  subRoles: "Sub-roles allow you to break down a main role into smaller, more specific groups. For example, a 'Tank' role could have sub-roles like 'Main Tank' and 'Off Tank'. The main role's capacity is automatically calculated from the sum of all sub-role capacities.",

  vcSidebarHelp:
    "Each block in the left column is one VC group. The header row shows the group name and how many roles it contains—click it to load that group in the main editor. Inside a group, each row is a role: click the row to edit that role's details on the right. Vertical arrows reorder groups or roles. The + in the top bar adds a new VC group; the + Add Role row at the bottom of a group adds another role slot.",

  vcGroupPtt:
    "When enabled, this VC group can require push-to-talk for voice routing tied to group config. Turn it on only if your event expects PTT discipline for this channel bundle.",

  vcRoleEditorIntro:
    "You are editing one role at a time. The following tour stops walk field-by-field: display name, member cap, optional sub-roles that split capacity, Discord role requirements (when no sub-roles), overflow copies when the role fills, and—if you use multiple VC groups—which group this role belongs to for voice."
};

