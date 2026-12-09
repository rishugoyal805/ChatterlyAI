"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  X,
  PenTool,
  Code2,
  CheckSquare,
  Eraser,
  Trash2,
  Sparkles,
  Plus,
  Check,
  Wand2,
  Download,
} from "lucide-react";
import { toast } from "sonner";
import ResizeHandle from "@/components/ResizeHandle";

/**
 * Split-screen collaborative Study Room (transient Socket.IO Whiteboard + Shared
 * Code Pad with zero backend RAM retention + MongoDB-backed Group Tasks board).
 */
export default function StudyRoomPanel({
  open,
  chatboxId,
  socketRef,
  desktopWidth = null,
  isResizing = false,
  onResizeStart = null,
  onResetWidth = null,
  onClose,
  onAskAiWithContext,
  prefillCode = null,
}) {
  const [tab, setTab] = useState("board"); // "board" | "code" | "tasks"
  const [penColor, setPenColor] = useState("#1C1F1A");
  const [eraser, setEraser] = useState(false);
  const [sharedCode, setSharedCode] = useState("// Write code together here...\n");
  const [codeLang, setCodeLang] = useState("javascript");
  const [tasks, setTasks] = useState([]);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskDue, setNewTaskDue] = useState("");
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [extracting, setExtracting] = useState(false);

  const canvasRef = useRef(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef(null);

  const drawSegment = ({ x0, y0, x1, y1, color, size }) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x0 * w, y0 * h);
    ctx.lineTo(x1 * w, y1 * h);
    ctx.stroke();
  };

  const clearCanvasLocal = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const loadTasks = async () => {
    if (!chatboxId) return;
    setLoadingTasks(true);
    try {
      const res = await fetch(`/api/group-tasks?chatboxId=${chatboxId}`);
      if (res.ok) {
        const data = await res.json();
        setTasks(Array.isArray(data?.tasks) ? data.tasks : []);
      }
    } catch {
      // ignore
    } finally {
      setLoadingTasks(false);
    }
  };

  useEffect(() => {
    if (open && chatboxId) {
      loadTasks();
    }
  }, [open, chatboxId]);

  useEffect(() => {
    if (!prefillCode?.seq || !prefillCode?.text) return;
    setTab("code");
    setSharedCode(prefillCode.text);
    socketRef?.current?.emit("study-room-sync", {
      roomId: chatboxId,
      type: "code",
      code: prefillCode.text,
      lang: codeLang,
    });
  }, [prefillCode?.seq]);

  useEffect(() => {
    const sock = socketRef?.current;
    if (!open || !sock) return;

    const handleSync = (payload) => {
      if (!payload || String(payload.roomId) !== String(chatboxId)) return;
      if (payload.type === "draw" && payload.segment) {
        drawSegment(payload.segment);
      } else if (payload.type === "clear") {
        clearCanvasLocal();
      } else if (payload.type === "code" && typeof payload.code === "string") {
        setSharedCode(payload.code);
        if (payload.lang) setCodeLang(payload.lang);
      }
    };

    sock.on("study-room-sync", handleSync);
    return () => sock.off("study-room-sync", handleSync);
  }, [open, chatboxId, socketRef]);

  const getNormCoords = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e) => {
    drawingRef.current = true;
    lastPointRef.current = getNormCoords(e);
  };

  const handlePointerMove = (e) => {
    if (!drawingRef.current || !lastPointRef.current) return;
    const nextPt = getNormCoords(e);
    const segment = {
      x0: lastPointRef.current.x,
      y0: lastPointRef.current.y,
      x1: nextPt.x,
      y1: nextPt.y,
      color: eraser ? "#FFFFFF" : penColor,
      size: eraser ? 14 : 2.5,
    };
    drawSegment(segment);
    socketRef?.current?.emit("study-room-sync", {
      roomId: chatboxId,
      type: "draw",
      segment,
    });
    lastPointRef.current = nextPt;
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
    lastPointRef.current = null;
  };

  const handleClearBoard = () => {
    clearCanvasLocal();
    socketRef?.current?.emit("study-room-sync", {
      roomId: chatboxId,
      type: "clear",
    });
  };

  const handleDownloadBoard = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = "study-whiteboard.png";
    a.click();
  };

  const handleCodeChange = (nextVal) => {
    setSharedCode(nextVal);
    socketRef?.current?.emit("study-room-sync", {
      roomId: chatboxId,
      type: "code",
      code: nextVal,
      lang: codeLang,
    });
  };

  const handleAddTask = async (e) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    try {
      const res = await fetch("/api/group-tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chatboxId,
          title: newTaskTitle.trim(),
          dueDate: newTaskDue.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.task) {
        setTasks((prev) => [data.task, ...prev]);
        setNewTaskTitle("");
        setNewTaskDue("");
      }
    } catch {
      toast.error("Could not add task.");
    }
  };

  const handleExtractTasks = async () => {
    setExtracting(true);
    try {
      const res = await fetch("/api/group-tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chatboxId, action: "extract" }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        await loadTasks();
        toast.success(
          data.added > 0
            ? `Extracted ${data.added} task(s) from chat!`
            : "No new action items found in recent messages."
        );
      }
    } catch {
      toast.error("Could not extract tasks.");
    } finally {
      setExtracting(false);
    }
  };

  const handleToggleTask = async (task) => {
    const nextDone = !task.completed;
    setTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, completed: nextDone } : t))
    );
    try {
      await fetch("/api/group-tasks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskId: task.id,
          chatboxId,
          completed: nextDone,
        }),
      });
    } catch {
      toast.error("Failed to update task.");
    }
  };

  const handleDeleteTask = async (id) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
    try {
      await fetch(`/api/group-tasks?id=${encodeURIComponent(id)}&chatboxId=${chatboxId}`, {
        method: "DELETE",
      });
    } catch {
      toast.error("Failed to remove task.");
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="study-room-panel"
          initial={
            desktopWidth
              ? { opacity: 0, width: 0, x: 0 }
              : { opacity: 0, width: "100%", x: 24 }
          }
          animate={
            desktopWidth
              ? { opacity: 1, width: desktopWidth, x: 0 }
              : { opacity: 1, width: "100%", x: 0 }
          }
          exit={
            desktopWidth
              ? { opacity: 0, width: 0, x: 0 }
              : { opacity: 0, width: "100%", x: 24 }
          }
          transition={
            isResizing
              ? { duration: 0 }
              : { duration: 0.24, ease: [0.22, 1, 0.36, 1] }
          }
          className="fixed inset-0 z-50 md:static md:z-auto w-full md:w-[400px] lg:w-[460px] border-l border-[#D6CFBF] bg-[#FDFAF5] flex flex-col h-full min-h-0 overflow-hidden flex-shrink-0 relative"
        >
          {desktopWidth && onResizeStart && (
            <ResizeHandle
              side="left"
              active={isResizing}
              onMouseDown={onResizeStart}
              onTouchStart={onResizeStart}
              onDoubleClick={onResetWidth}
            />
          )}
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-[#E8E2D6] bg-[#F3EDE1] flex-shrink-0">
            <div className="flex items-center gap-1.5">
              {[
                { id: "board", label: "Whiteboard", icon: PenTool },
                { id: "code", label: "Code Pad", icon: Code2 },
                { id: "tasks", label: `Tasks (${tasks.length})`, icon: CheckSquare },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-all duration-150 ${
                      tab === item.id
                        ? "bg-[#3A4A3A] text-[#FDFAF5] border-[#3A4A3A] shadow-sm"
                        : "bg-[#FDFAF5] text-[#5C6B5C] border-[#D6CFBF] hover:bg-[#EDE7DA] hover:border-[#7A8F6F]"
                    }`}
                  >
                    <Icon size={12} /> {item.label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-md hover:bg-[#EDE7DA] hover:text-[#1C1F1A] bg-transparent border-none text-[#7A7568] cursor-pointer transition-colors duration-150"
              title="Close Study Room"
            >
              <X size={15} />
            </button>
          </div>

          <AnimatePresence mode="wait">
            {/* Whiteboard Tab */}
            {tab === "board" && (
              <motion.div
                key="tab-board"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: "easeOut" }}
                className="flex-1 flex flex-col p-3 gap-2.5 min-h-0"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {["#1C1F1A", "#3A4A3A", "#B94040", "#2563EB"].map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => {
                          setPenColor(c);
                          setEraser(false);
                        }}
                        className={`w-5 h-5 rounded-full border-2 cursor-pointer transition-transform duration-150 hover:scale-110 ${
                          !eraser && penColor === c ? "border-[#1C1F1A] scale-110" : "border-[#D6CFBF]"
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                    <button
                      type="button"
                      onClick={() => setEraser((e) => !e)}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] border cursor-pointer transition-colors duration-150 ${
                        eraser
                          ? "bg-[#3A4A3A] text-[#FDFAF5] border-[#3A4A3A]"
                          : "bg-[#F3EDE1] text-[#4A4540] border-[#D6CFBF] hover:bg-[#EDE7DA] hover:border-[#7A8F6F]"
                      }`}
                    >
                      <Eraser size={11} /> Eraser
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleDownloadBoard}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#F3EDE1] hover:bg-[#EDE7DA] hover:border-[#7A8F6F] text-[#4A4540] border border-[#D6CFBF] text-[11px] cursor-pointer transition-colors duration-150"
                    >
                      <Download size={11} /> PNG
                    </button>
                    <button
                      type="button"
                      onClick={handleClearBoard}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#FCEAEA] hover:bg-[#F8D8D8] text-[#B94040] border border-[#F5CACA] text-[11px] cursor-pointer transition-colors duration-150"
                    >
                      <Trash2 size={11} /> Clear
                    </button>
                  </div>
                </div>

                <canvas
                  ref={canvasRef}
                  width={640}
                  height={480}
                  onMouseDown={handlePointerDown}
                  onMouseMove={handlePointerMove}
                  onMouseUp={handlePointerUp}
                  onMouseLeave={handlePointerUp}
                  onTouchStart={handlePointerDown}
                  onTouchMove={handlePointerMove}
                  onTouchEnd={handlePointerUp}
                  className="study-whiteboard flex-1 w-full bg-white rounded-xl border border-[#D6CFBF] cursor-crosshair touch-none shadow-inner"
                />
                <p className="text-[11px] text-[#7A7568]">
                  Draw together in real time—nothing stored in server memory.
                </p>
              </motion.div>
            )}

            {/* Code Pad Tab */}
            {tab === "code" && (
              <motion.div
                key="tab-code"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: "easeOut" }}
                className="flex-1 flex flex-col p-3 gap-2.5 min-h-0"
              >
                <div className="flex items-center justify-between gap-2">
                  <select
                    value={codeLang}
                    onChange={(e) => setCodeLang(e.target.value)}
                    className="px-2.5 py-1 rounded-lg bg-[#F3EDE1] hover:bg-[#EDE7DA] border border-[#D6CFBF] text-xs text-[#1C1F1A] cursor-pointer transition-colors duration-150"
                  >
                    <option value="javascript">JavaScript</option>
                    <option value="python">Python</option>
                    <option value="sql">SQL</option>
                    <option value="html">HTML</option>
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      onAskAiWithContext?.(
                        `Review or debug this shared ${codeLang} snippet from our Study Room:\n\`\`\`${codeLang}\n${sharedCode.slice(0, 2200)}\n\`\`\``
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#3A4A3A] text-[#FDFAF5] text-xs border-none cursor-pointer hover:bg-[#1C1F1A] transition-colors duration-150"
                  >
                    <Sparkles size={12} /> Ask @AI to Review Code
                  </button>
                </div>
                <textarea
                  value={sharedCode}
                  onChange={(e) => handleCodeChange(e.target.value)}
                  spellCheck={false}
                  className="flex-1 w-full p-3 rounded-xl bg-[#1C1F1A] text-[#F3EDE1] font-mono text-xs leading-relaxed border border-[#343B31] resize-none focus:outline-none focus:border-[#5C6B5C] transition-colors duration-150"
                />
              </motion.div>
            )}

            {/* Group Tasks Tab */}
            {tab === "tasks" && (
              <motion.div
                key="tab-tasks"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: "easeOut" }}
                className="flex-1 flex flex-col p-3 gap-3 overflow-y-auto min-h-0 thin-scroll"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#5C6B5C]">
                    Shared Action Items
                  </span>
                  <button
                    type="button"
                    onClick={handleExtractTasks}
                    disabled={extracting}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#EDF2EC] hover:bg-[#DCE7DA] text-[#3A4A3A] border border-[#B8C7B4] text-[11px] font-medium cursor-pointer disabled:opacity-50 transition-colors duration-150"
                  >
                    <Wand2 size={11} />
                    {extracting ? "Scanning chat…" : "Extract Tasks from Chat"}
                  </button>
                </div>

                <form onSubmit={handleAddTask} className="space-y-2">
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newTaskTitle}
                      onChange={(e) => setNewTaskTitle(e.target.value)}
                      placeholder="Add shared task or deadline…"
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#F3EDE1] border border-[#D6CFBF] focus:border-[#5C6B5C] focus:outline-none text-xs text-[#1C1F1A] transition-colors duration-150"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg bg-[#3A4A3A] hover:bg-[#1C1F1A] text-[#FDFAF5] text-xs border-none cursor-pointer inline-flex items-center gap-1 transition-colors duration-150"
                    >
                      <Plus size={12} /> Add
                    </button>
                  </div>
                  <input
                    type="text"
                    value={newTaskDue}
                    onChange={(e) => setNewTaskDue(e.target.value)}
                    placeholder="Optional due date (e.g. Friday 5pm)"
                    className="w-full px-2.5 py-1 rounded-lg bg-[#F3EDE1] border border-[#D6CFBF] focus:border-[#5C6B5C] focus:outline-none text-[11px] text-[#4A4540] transition-colors duration-150"
                  />
                </form>

                {loadingTasks ? (
                  <p className="text-xs text-[#7A7568]">Loading tasks…</p>
                ) : tasks.length === 0 ? (
                  <p className="text-xs text-[#A09B92] text-center py-6">
                    No shared tasks yet. Add one above or extract from chat messages.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {tasks.map((t) => (
                      <div
                        key={t.id}
                        className="flex items-start justify-between gap-2 p-2.5 rounded-xl bg-[#F3EDE1] hover:bg-[#EDE7DA] border border-[#D6CFBF] hover:border-[#7A8F6F] transition-all duration-150"
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleTask(t)}
                          className="flex items-start gap-2 text-left bg-transparent border-none cursor-pointer flex-1 min-w-0 p-0"
                        >
                          <span
                            className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 transition-colors duration-150 ${
                              t.completed
                                ? "bg-[#3A4A3A] border-[#3A4A3A] text-white"
                                : "border-[#7A7568] bg-white hover:border-[#5C6B5C]"
                            }`}
                          >
                            {t.completed && <Check size={10} />}
                          </span>
                          <div className="min-w-0">
                            <p
                              className={`text-xs transition-colors duration-150 ${
                                t.completed
                                  ? "line-through text-[#A09B92]"
                                  : "text-[#1C1F1A] font-medium"
                              }`}
                            >
                              {t.title}
                            </p>
                            {(t.assignee || t.dueDate) && (
                              <p className="text-[10px] text-[#7A7568] mt-0.5">
                                {[t.assignee, t.dueDate].filter(Boolean).join(" · ")}
                              </p>
                            )}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTask(t.id)}
                          className="p-1 rounded-md text-[#A09B92] hover:text-[#B94040] hover:bg-[#FCEAEA] bg-transparent border-none cursor-pointer transition-colors duration-150"
                          title="Delete task"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
