import { getChatName, isSameDay } from "./utils/chatLogics";

test("getChatName returns the other user's name in a 1:1 chat", () => {
  const me = { _id: "1", name: "Me" };
  const chat = { isGroupChat: false, users: [me, { _id: "2", name: "Asha" }] };
  expect(getChatName(me, chat)).toBe("Asha");
});

test("isSameDay compares calendar days", () => {
  expect(isSameDay("2024-01-01T10:00:00", "2024-01-01T22:00:00")).toBe(true);
  expect(isSameDay("2024-01-01T10:00:00", "2024-01-02T10:00:00")).toBe(false);
});
