import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabase";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { usePresence } from "@/hooks/usePresence";
import {
  ActivityIndicator,
  FlatList,
  Image,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

type ChatPreview = {
  id: string;
  is_group: boolean;
  group_name: string | null;
  other_username: string | null;
  last_message: string | null;
  last_at: string | null;
};

function timeAgo(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const diff = Math.floor((now.getTime() - d.getTime()) / 1000);
  if (diff < 60) return "now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  return d.toLocaleDateString();
}

type ChatPreviewWithOtherId = ChatPreview & { other_user_id: string | null; other_avatar_url: string | null };

export default function ChatListScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const [chats, setChats] = useState<ChatPreviewWithOtherId[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const onlineIds = usePresence();

  const loadChats = useCallback(async () => {
    if (!user) return;

    const { data: memberRows } = await supabase
      .from("chat_members")
      .select("chat_id")
      .eq("user_id", user.id);

    if (!memberRows?.length) {
      setLoading(false);
      setChats([]);
      return;
    }

    const chatIds = memberRows.map((r) => r.chat_id);

    const { data: chatData } = await supabase
      .from("chats")
      .select("id, is_group, group_name, created_at")
      .in("id", chatIds)
      .order("created_at", { ascending: false });

    if (!chatData) { setLoading(false); return; }

    const previews: ChatPreview[] = await Promise.all(
      chatData.map(async (chat) => {
        let other_username: string | null = null;
        let other_user_id: string | null = null;

        let other_avatar_url: string | null = null;
        if (!chat.is_group) {
          const { data: members } = await supabase
            .from("chat_members")
            .select("user_id")
            .eq("chat_id", chat.id)
            .neq("user_id", user.id)
            .limit(1);
          other_user_id = members?.[0]?.user_id ?? null;
          if (other_user_id) {
            const { data: profile } = await supabase
              .from("profiles").select("username, avatar_url")
              .eq("id", other_user_id).single();
            if (profile) {
              other_username = (profile as any).username ?? null;
              other_avatar_url = (profile as any).avatar_url ?? null;
            } else {
              // avatar_url column may not exist yet — fall back
              const { data: p2 } = await supabase
                .from("profiles").select("username")
                .eq("id", other_user_id).single();
              other_username = (p2 as any)?.username ?? null;
            }
          }
        }

        const { data: msgs } = await supabase
          .from("messages")
          .select("content, image_url, created_at")
          .eq("chat_id", chat.id)
          .order("created_at", { ascending: false })
          .limit(1);

        const last = msgs?.[0];
        return {
          id: chat.id,
          is_group: chat.is_group,
          group_name: chat.group_name,
          other_username,
          other_user_id,
          other_avatar_url,
          last_message: last?.image_url ? "📷 Photo" : (last?.content ?? null),
          last_at: last?.created_at ?? chat.created_at,
        };
      }),
    );

    previews.sort((a, b) => ((b.last_at ?? "") > (a.last_at ?? "") ? 1 : -1));
    setChats(previews);
    setLoading(false);
  }, [user]);

  useFocusEffect(useCallback(() => { loadChats(); }, [loadChats]));

  useEffect(() => {
    const channel = supabase
      .channel("chat-list-updates")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, () => loadChats())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [loadChats]);

  const filtered = search.trim()
    ? chats.filter((c) => {
        const name = c.is_group ? (c.group_name ?? "") : (c.other_username ?? "");
        return name.toLowerCase().includes(search.toLowerCase());
      })
    : chats;

  const renderItem = ({ item }: { item: ChatPreviewWithOtherId }) => {
    const name = item.is_group ? (item.group_name ?? "Group") : (item.other_username ?? "Unknown");
    const initial = item.is_group ? null : name[0]?.toUpperCase();
    const isOnline = !item.is_group && item.other_user_id ? onlineIds.has(item.other_user_id) : false;

    return (
      <TouchableOpacity
        style={styles.row}
        onPress={() => router.push({ pathname: "/(app)/chat/[id]", params: { id: item.id } })}
        activeOpacity={0.7}
      >
        <View style={styles.avatarWrap}>
          {item.is_group ? (
            <View style={styles.avatar}>
              <Ionicons name="people" size={24} color="#0084FF" />
            </View>
          ) : item.other_avatar_url ? (
            <Image source={{ uri: item.other_avatar_url }} style={styles.avatar} />
          ) : (
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initial}</Text>
            </View>
          )}
          {isOnline && <View style={styles.onlineDot} />}
        </View>

        <View style={styles.info}>
          <View style={styles.topRow}>
            <Text style={styles.name} numberOfLines={1}>{name}</Text>
            {item.last_at && <Text style={styles.time}>{timeAgo(item.last_at)}</Text>}
          </View>
          <Text style={styles.preview} numberOfLines={1}>
            {item.last_message ?? "No messages yet"}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  if (loading) return <ActivityIndicator style={{ flex: 1, backgroundColor: "#1A1A1A" }} color="#0084FF" />;

  return (
    <View style={styles.container}>
      {/* Search bar */}
      <View style={styles.searchWrap}>
        <Ionicons name="search" size={16} color="#6E6E73" style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search"
          placeholderTextColor="#6E6E73"
          value={search}
          onChangeText={setSearch}
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => setSearch("")}>
            <Ionicons name="close-circle" size={17} color="#6E6E73" />
          </TouchableOpacity>
        )}
      </View>

      {filtered.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="chatbubbles-outline" size={56} color="#3A3A3C" />
          <Text style={styles.emptyText}>No chats yet</Text>
          <Text style={styles.emptyHint}>Tap the compose icon to start a conversation.</Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(i) => i.id}
          renderItem={renderItem}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#1A1A1A" },
  searchWrap: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: "#3A3A3C", borderRadius: 12,
    marginHorizontal: 14, marginVertical: 10,
    paddingHorizontal: 12, paddingVertical: 9,
  },
  searchIcon: { marginRight: 8 },
  searchInput: { flex: 1, fontSize: 15, color: "#FFFFFF" },
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 10 },
  avatarWrap: { position: "relative", marginRight: 13 },
  avatar: {
    width: 54, height: 54, borderRadius: 27,
    backgroundColor: "#3A3A3C",
    alignItems: "center", justifyContent: "center",
  },
  avatarText: { fontSize: 20, fontWeight: "700", color: "#FFFFFF" },
  onlineDot: {
    position: "absolute", bottom: 1, right: 1,
    width: 13, height: 13, borderRadius: 7,
    backgroundColor: "#31A24C", borderWidth: 2, borderColor: "#1A1A1A",
  },
  info: { flex: 1 },
  topRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 3 },
  name: { fontSize: 15, fontWeight: "600", color: "#FFFFFF", flex: 1 },
  time: { fontSize: 12, color: "#6E6E73", marginLeft: 8 },
  preview: { fontSize: 13, color: "#A0A0A5" },
  separator: { height: 1, backgroundColor: "#2C2C2E", marginLeft: 83 },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10 },
  emptyText: { fontSize: 18, fontWeight: "700", color: "#FFFFFF", marginTop: 6 },
  emptyHint: { fontSize: 14, color: "#6E6E73", textAlign: "center", paddingHorizontal: 40 },
});
