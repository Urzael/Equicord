/*
 * Equicord, a Discord client mod
 * Copyright (c) 2026 elidinis
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./style.css";

import { isPluginEnabled, plugins } from "@api/PluginManager";
import { definePluginSettings } from "@api/Settings";
import ErrorBoundary from "@components/ErrorBoundary";
import { classNameFactory } from "@utils/css";
import { copyWithToast } from "@utils/discord";
import definePlugin, { OptionType } from "@utils/types";
import { ChannelStore, GuildMemberStore, StreamerModeStore, UserStore, useStateFromStores } from "@webpack/common";

const cl = classNameFactory("vc-uid-");

const SMYN_NAME = "ShowMeYourName";
const MENTION_AVATARS_NAME = "MentionAvatars";

type ColorStrings = { primaryColor?: string | null; secondaryColor?: string | null; tertiaryColor?: string | null; } | null | undefined;
type Location = "messages" | "replies" | "mentions";

const settings = definePluginSettings({
    messages: {
        type: OptionType.BOOLEAN,
        default: true,
        description: "Show user IDs after names in messages.",
    },
    replies: {
        type: OptionType.BOOLEAN,
        default: true,
        description: "Show user IDs after names in replies.",
    },
    mentions: {
        type: OptionType.BOOLEAN,
        default: true,
        description: "Show user IDs after names in mentions.",
    },
    useRoleColor: {
        type: OptionType.BOOLEAN,
        default: true,
        description: "Color the ID with the user's role color (including role gradients).",
    },
    roleColorBrightness: {
        type: OptionType.SLIDER,
        default: -25,
        markers: [-50, -25, 0, 25, 50],
        stickToMarkers: false,
        description: "Brighten or darken the role color by this percentage. -25 matches ShowMeYourName's default \"Role-25\".",
    },
    clickToCopy: {
        type: OptionType.BOOLEAN,
        default: true,
        description: "Copy the ID to your clipboard when you click it.",
    },
    hideInStreamerMode: {
        type: OptionType.BOOLEAN,
        default: true,
        description: "Hide IDs while Streamer Mode is on.",
    },
});

/* ---------- color helpers ---------- */

let canvasCtx: CanvasRenderingContext2D | null = null;
const brightnessCache = new Map<string, string>();

function adjustBrightness(color: string, percent: number): string {
    if (!percent) return color;

    const key = `${color}|${percent}`;
    const cached = brightnessCache.get(key);
    if (cached) return cached;

    if (!canvasCtx) {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 1;
        canvasCtx = canvas.getContext("2d", { willReadFrequently: true });
        if (!canvasCtx) return color;
    }

    canvasCtx.clearRect(0, 0, 1, 1);
    canvasCtx.fillStyle = "#000000";
    canvasCtx.fillStyle = color;
    canvasCtx.fillRect(0, 0, 1, 1);
    const [r, g, b] = canvasCtx.getImageData(0, 0, 1, 1).data;

    const adj = (v: number) => Math.max(0, Math.min(255, v + Math.round(v * (percent / 100))));
    const hex = `#${((adj(r) << 16) | (adj(g) << 8) | adj(b)).toString(16).padStart(6, "0")}`;
    const result = hex === "#ffffff" || hex === "#000000" ? color : hex;

    brightnessCache.set(key, result);
    return result;
}

function getMemberColors(guildId: string | null | undefined, userId: string): ColorStrings {
    if (!guildId) return null;
    const member: any = GuildMemberStore.getMember(guildId, userId);
    if (!member) return null;
    return member.colorStrings ?? (member.colorString ? { primaryColor: member.colorString } : null);
}

function buildStyle(colors: ColorStrings): React.CSSProperties | undefined {
    if (!settings.store.useRoleColor || !colors?.primaryColor) return undefined;

    const pct = settings.store.roleColorBrightness;
    const primary = adjustBrightness(colors.primaryColor, pct);
    const secondary = colors.secondaryColor ? adjustBrightness(colors.secondaryColor, pct) : null;
    const tertiary = colors.tertiaryColor ? adjustBrightness(colors.tertiaryColor, pct) : null;

    if (!secondary) {
        return { color: primary, WebkitTextFillColor: primary, backgroundImage: "none" };
    }

    const stops = [primary, secondary, tertiary, primary].filter(Boolean).join(",");
    return {
        color: primary,
        backgroundImage: `linear-gradient(to right,${stops})`,
        backgroundSize: "100px auto",
        backgroundClip: "text",
        WebkitBackgroundClip: "text",
        WebkitTextFillColor: "transparent",
        animation: "none",
    };
}

/* ---------- the ID tag ---------- */

const UserIdTag = ErrorBoundary.wrap(function UserIdTag({ userId, colors, location }: {
    userId: string;
    colors: ColorStrings;
    location: Location;
}) {
    const store = settings.use([location, "clickToCopy", "hideInStreamerMode", "useRoleColor", "roleColorBrightness"]);
    const streamerMode = useStateFromStores([StreamerModeStore], () => StreamerModeStore.enabled);

    if (!userId || !store[location]) return null;
    if (store.hideInStreamerMode && streamerMode) return null;

    return (
        <span
            className={cl("tag", { clickable: store.clickToCopy, mention: location === "mentions" })}
            style={buildStyle(colors)}
            title={store.clickToCopy ? "Click to copy user ID" : undefined}
            onClick={store.clickToCopy
                ? e => {
                    // Don't open the profile popout / jump to the replied message when copying.
                    e.stopPropagation();
                    e.preventDefault();
                    copyWithToast(userId, "User ID copied to clipboard!");
                }
                : undefined}
        >
            ({userId})
        </span>
    );
}, { noop: true });

/* ---------- shared logic ---------- */

function getMessageTag(props: any, colorString?: string | null, colorStrings?: ColorStrings) {
    const { message, userOverride, isRepliedMessage } = props ?? {};
    // Webhook "authors" don't have real user IDs.
    if (!message || (message.webhookId && !message.interaction)) return null;

    const userId: string | undefined = (userOverride ?? message.author)?.id;
    if (!userId) return null;

    const guildId = ChannelStore.getChannel(message.channel_id)?.guild_id;
    const colors: ColorStrings = colorStrings
        ?? (colorString ? { primaryColor: colorString } : null)
        ?? getMemberColors(guildId, userId);

    return <UserIdTag userId={userId} colors={colors} location={isRepliedMessage ? "replies" : "messages"} />;
}

function getMentionTag(userId: string, channelId?: string | null) {
    const guildId = channelId ? ChannelStore.getChannel(channelId)?.guild_id : null;
    return <UserIdTag userId={userId} colors={getMemberColors(guildId, userId)} location="mentions" />;
}

/* ---------- standalone mode (ShowMeYourName disabled) ---------- */

// Called from the message/reply username patch. Returns the original children with the ID appended.
function renderMessageChildren(original: any, props: any, colorString?: string | null, colorStrings?: ColorStrings) {
    const tag = getMessageTag(props, colorString, colorStrings);
    return tag ? <>{original}{tag}</> : original;
}

// Called from the mention patch. Returns null to fall back to Discord's own mention text.
function renderMentionChildren(props: any) {
    if (!settings.store.mentions) return null;

    const userId: string | undefined = props?.userId;
    if (!userId) return null;

    const user = UserStore.getUser(userId);
    if (!user) return null;

    const guildId = props.channelId ? ChannelStore.getChannel(props.channelId)?.guild_id : null;
    const nick = guildId ? GuildMemberStore.getNick(guildId, userId) : null;
    const name = nick || (user as any).globalName || user.username;

    return <>@{name}{getMentionTag(userId, props.channelId)}</>;
}

const standalone = () => !isPluginEnabled(SMYN_NAME);

/* ---------- ShowMeYourName mode ---------- */

let smynOriginals: Record<string, Function> | null = null;

function hookShowMeYourName() {
    const smyn: any = plugins[SMYN_NAME];
    if (!smyn || smynOriginals || !isPluginEnabled(SMYN_NAME)) return;

    // SMYN's patches call these through Vencord.Plugins.plugins.ShowMeYourName at render time,
    // so wrapping them here adds the ID wherever SMYN draws a name, without conflicting patches.
    const origMessage = smyn.getMessageNameElement;
    const origMention = smyn.getMentionNameElement;
    smynOriginals = { getMessageNameElement: origMessage, getMentionNameElement: origMention };

    smyn.getMessageNameElement = (props: any) => {
        const element = origMessage(props);
        if (!element) return element;
        const tag = getMessageTag(props, props?.colorString, props?.colorStrings);
        return tag ? <>{element}{tag}</> : element;
    };

    smyn.getMentionNameElement = (props: any) => {
        const element = origMention(props);
        if (!element || !props?.userId) return element;
        return <>{element}{getMentionTag(props.userId, props.channelId)}</>;
    };
}

function unhookShowMeYourName() {
    const smyn: any = plugins[SMYN_NAME];
    if (smyn && smynOriginals) {
        smyn.getMessageNameElement = smynOriginals.getMessageNameElement;
        smyn.getMentionNameElement = smynOriginals.getMentionNameElement;
    }
    smynOriginals = null;
}

export default definePlugin({
    name: "ShowUserIds",
    description: "Shows each user's Discord ID in parentheses right after their name in messages, replies and mentions, in their role color. Works on its own or together with ShowMeYourName.",
    authors: [{ name: "elidinis", id: 223510183299514369n }],
    tags: ["Appearance", "Utility"],
    settings,

    // These patches only apply when ShowMeYourName is disabled. When it's enabled,
    // SMYN already patches these spots, so this plugin hooks into SMYN instead.
    patches: [
        {
            // Append the ID to message and reply usernames.
            find: '="SYSTEM_TAG"',
            predicate: standalone,
            replacement: {
                match: /(?<=colorString:(\i),colorStrings:(\i).{0,900}?onClick:\i,onContextMenu:\i,children:)(.{0,250}?)(?=,"data-text":\i\+\i)/,
                replace: "$self.renderMessageChildren($3,arguments[0],$1,$2)"
            }
        },
        {
            // Append the ID to user mentions.
            find: ".USER_MENTION)",
            predicate: () => standalone() && !isPluginEnabled(MENTION_AVATARS_NAME),
            group: true,
            replacement: [
                {
                    match: /(?=function \i\(\i\){return\(0)/,
                    replace: "const vcShowUserIdsMention=$self.renderMentionChildren(arguments[0]);"
                },
                {
                    match: /(?<=onContextMenu:\i,\.\.\.\i,children:)/,
                    replace: "vcShowUserIdsMention??"
                }
            ]
        }
    ],

    start() {
        hookShowMeYourName();
    },

    stop() {
        unhookShowMeYourName();
        brightnessCache.clear();
        canvasCtx = null;
    },

    renderMessageChildren,
    renderMentionChildren,
});
