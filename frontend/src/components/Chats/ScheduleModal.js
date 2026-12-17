import React, { useEffect, useMemo, useState } from "react";
import {
  Box,
  Button,
  Flex,
  FormControl,
  FormLabel,
  IconButton,
  Input,
  Modal,
  Select,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Text,
  Textarea,
  Wrap,
  WrapItem,
  useBreakpointValue,
} from "@chakra-ui/react";
import { RepeatIcon, TrashIcon } from "../../icons";
import { formatDayLabel, formatTime } from "../../utils/chatLogics";

// value for <input type="datetime-local"> in local time
const toLocalInput = d => {
  const pad = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const quickPicks = () => {
  const now = new Date();
  const picks = [];
  picks.push({ label: "In 1 hour", date: new Date(now.getTime() + 60 * 60 * 1000) });
  const evening = new Date(now);
  evening.setHours(19, 0, 0, 0);
  if (evening - now > 15 * 60 * 1000) picks.push({ label: "This evening, 7 PM", date: evening });
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  tomorrow.setHours(9, 0, 0, 0);
  picks.push({ label: "Tomorrow, 9 AM", date: tomorrow });
  const monday = new Date(now);
  monday.setDate(now.getDate() + ((8 - now.getDay()) % 7 || 7));
  monday.setHours(9, 0, 0, 0);
  picks.push({ label: "Monday, 9 AM", date: monday });
  return picks;
};

const whenLabel = d => `${formatDayLabel(d)}, ${formatTime(d)}`;

const ordinal = n => {
  const suffix = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (suffix[(v - 20) % 10] || suffix[v] || suffix[0]);
};

export const repeatLabel = (repeat, date) => {
  const d = date ? new Date(date) : null;
  if (repeat === "daily") return "Repeats every day";
  if (repeat === "weekdays") return "Repeats Mon–Fri";
  if (repeat === "weekly") return `Repeats every ${d ? d.toLocaleDateString([], { weekday: "long" }) : "week"}`;
  if (repeat === "monthly") return d ? `Repeats monthly on the ${ordinal(d.getDate())}` : "Repeats monthly";
  return "";
};

const ScheduleModal = ({ isOpen, onClose, initialText, scheduled, onSchedule, onCancelScheduled }) => {
  const [text, setText] = useState("");
  const [when, setWhen] = useState("");
  const [repeat, setRepeat] = useState("none");
  const [saving, setSaving] = useState(false);
  const size = useBreakpointValue({ base: "full", md: "md" });
  const picks = useMemo(() => (isOpen ? quickPicks() : []), [isOpen]);

  useEffect(() => {
    if (isOpen) {
      setText(initialText || "");
      setWhen("");
      setRepeat("none");
    }
  }, [isOpen, initialText]);

  const date = when ? new Date(when) : null;
  const tooSoon = date && date.getTime() - Date.now() < 60 * 1000;
  const valid = text.trim() && date && !Number.isNaN(date.getTime()) && !tooSoon;

  const submit = async () => {
    if (!valid) return;
    setSaving(true);
    const ok = await onSchedule(text.trim(), date, repeat);
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} size={size} scrollBehavior="inside" isCentered>
      <ModalOverlay />
      <ModalContent>
        <ModalHeader fontWeight="500">Schedule a message</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <FormControl mb={4}>
            <FormLabel fontSize="sm" color="accent">
              Message
            </FormLabel>
            <Textarea value={text} onChange={e => setText(e.target.value)} placeholder="Happy birthday! 🎂" rows={3} maxLength={5000} bg="surface.secondary" border="none" />
          </FormControl>

          <FormLabel fontSize="sm" color="accent">
            Send at
          </FormLabel>
          <Wrap spacing={2} mb={3}>
            {picks.map(p => {
              const active = when === toLocalInput(p.date);
              return (
                <WrapItem key={p.label}>
                  <Button size="sm" borderRadius="full" variant={active ? "solid" : "outline"} colorScheme="brand" onClick={() => setWhen(toLocalInput(p.date))}>
                    {p.label}
                  </Button>
                </WrapItem>
              );
            })}
          </Wrap>
          <Input type="datetime-local" value={when} min={toLocalInput(new Date(Date.now() + 60 * 1000))} onChange={e => setWhen(e.target.value)} />
          <FormLabel fontSize="sm" color="accent" mt={4}>
            Repeat
          </FormLabel>
          <Select value={repeat} onChange={e => setRepeat(e.target.value)}>
            <option value="none">Doesn't repeat</option>
            <option value="daily">Every day</option>
            <option value="weekdays">Every weekday (Mon–Fri)</option>
            <option value="weekly">Every week{date ? ` on ${date.toLocaleDateString([], { weekday: "long" })}` : ""}</option>
            <option value="monthly">Every month{date ? ` on day ${date.getDate()}` : ""}</option>
          </Select>
          <Text fontSize="xs" mt={2} color={tooSoon ? "red.400" : "text.secondary"}>
            {tooSoon
              ? "Pick a time at least 1 minute from now."
              : date
              ? `First message ${whenLabel(date)} (your time).${repeat !== "none" ? ` ${repeatLabel(repeat, date)} until you cancel it.` : ""}`
              : "Times are in your local time zone."}
          </Text>

          {scheduled.length > 0 && (
            <Box mt={6}>
              <Text fontSize="sm" color="accent" mb={2}>
                Scheduled in this chat ({scheduled.length})
              </Text>
              {scheduled.map(s => (
                <Flex key={s._id} align="center" gap={3} py={2} borderBottom="1px solid" borderColor="divider">
                  <Box flex="1" minW={0}>
                    <Text fontSize="sm" noOfLines={1}>
                      {s.content}
                    </Text>
                    <Text fontSize="xs" color="text.secondary">
                      {s.repeat && s.repeat !== "none" ? "Next: " : ""}
                      {whenLabel(new Date(s.sendAt))}
                    </Text>
                    {s.repeat && s.repeat !== "none" && (
                      <Text fontSize="xs" color="accent">
                        <RepeatIcon boxSize={3} mr={1} />
                        {repeatLabel(s.repeat, s.sendAt)}
                        {s.sentCount ? ` · sent ${s.sentCount}×` : ""}
                      </Text>
                    )}
                  </Box>
                  <IconButton size="sm" variant="ghost" aria-label={s.repeat && s.repeat !== "none" ? "Stop repeating message" : "Cancel scheduled message"} icon={<TrashIcon boxSize={4} />} onClick={() => onCancelScheduled(s)} />
                </Flex>
              ))}
            </Box>
          )}
        </ModalBody>
        <ModalFooter>
          <Button variant="ghost" mr={2} onClick={onClose}>
            Close
          </Button>
          <Button colorScheme="brand" onClick={submit} isDisabled={!valid} isLoading={saving}>
            Schedule
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};

export default ScheduleModal;
