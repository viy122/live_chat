import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabase";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from "react-native";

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

export default function ChatListScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const [chats, setChats] = useState<ChatPreview[]>([]);
  const [loading, setLoading] = useState(true);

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

    if (!chatData) {
      setLoading(false);
      return;
    }

    const previews: ChatPreview[] = await Promise.all(
      chatData.map(async (chat) => {
        let other_username: string | null = null;

        if (!chat.is_group) {
          const { data: members } = await supabase
            .from("chat_members")
            .select("user_id, profiles(username)")
            .eq("chat_id", chat.id)
            .neq("user_id", user.id)
            .limit(1);
          other_username = (members?.[0] as any)?.profiles?.username ?? null;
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
          last_message: last?.image_url ? "📷 Image" : (last?.content ?? null),
          last_at: last?.created_at ?? chat.created_at,
        };
      }),
    );

    previews.sort((a, b) => ((b.last_at ?? "") > (a.last_at ?? "") ? 1 : -1));
    setChats(previews);
    setLoading(false);
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      loadChats();
    }, [loadChats]),
  );

  useEffect(() => {
    const channel = supabase
      .channel("chat-list-updates")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages" },
        () => loadChats(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadChats]);

  const renderItem = ({ item }: { item: ChatPreview }) => (
    <TouchableOpacity
      style={styles.row}
      onPress={() =>
        router.push({ pathname: "/(app)/chat/[id]", params: { id: item.id } })
      }
    >
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>
          {item.is_group
            ? "👥"
            : (item.other_username?.[0] ?? "?").toUpperCase()}
        </Text>
      </View>
      <View style={styles.info}>
        <View style={styles.topRow}>
          <Text style={styles.name} numberOfLines={1}>
            {item.is_group
              ? (item.group_name ?? "Group")
              : (item.other_username ?? "Unknown")}
          </Text>
          {item.last_at && (
            <Text style={styles.time}>{timeAgo(item.last_at)}</Text>
          )}
        </View>
        <Text style={styles.preview} numberOfLines={1}>
          {item.last_message ?? "No messages yet"}
        </Text>
      </View>
    </TouchableOpacity>
  );

  if (loading)
    return (
      <ActivityIndicator
        style={{ flex: 1, backgroundColor: "#120d1e" }}
        color="#a78bfa"
      />
    );

  return (
    <View style={styles.container}>
      {chats.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>No chats yet.</Text>
          <Text style={styles.emptyHint}>Tap ✏️ to start a conversation.</Text>
        </View>
      ) : (
        <FlatList
          data={chats}
          keyExtractor={(i) => i.id}
          renderItem={renderItem}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#120d1e" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: "#2a1f3d",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 13,
    borderWidth: 1.5,
    borderColor: "#3d2f6b",
  },
  avatarText: { fontSize: 20, fontWeight: "700", color: "#a78bfa" },
  info: { flex: 1 },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  name: { fontSize: 15, fontWeight: "700", color: "#d4c5f5", flex: 1 },
  time: { fontSize: 11, color: "#8b7aaa", marginLeft: 8 },
  preview: { fontSize: 13, color: "#8b7aaa" },
  separator: { height: 1, backgroundColor: "#1e1530", marginLeft: 83 },
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#120d1e",
  },
  emptyText: {
    fontSize: 18,
    fontWeight: "700",
    color: "#d4c5f5",
    marginBottom: 8,
  },
  emptyHint: { fontSize: 14, color: "#8b7aaa" },
});
