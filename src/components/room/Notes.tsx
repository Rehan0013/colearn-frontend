"use client";
import { useEffect, useRef, useState, memo } from "react";
import { useDispatch, useSelector } from "react-redux";
import { 
    Save, History, Download, FileText, Check, Loader2, Sparkles, 
    Square, Circle, Minus, Pencil, Type, Eraser, Trash2, 
    Undo2, Redo2, MousePointer2
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { localEdit, setIsSaving, toggleHistory } from "@/store/slices/notesSlice";
import type { RootState } from "@/store";
import { notesApi } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { VersionHistory } from "./VersionHistory";
import { cn } from "@/lib/utils";
import toast from "react-hot-toast";
import { getSocket } from "@/lib/socket";

interface Props {
    roomId: string;
    updateNote: (content: string) => void;
}

interface Point {
    x: number;
    y: number;
}

interface WhiteboardElement {
    id: string;
    type: "pencil" | "line" | "rectangle" | "ellipse" | "text";
    x: number;
    y: number;
    width: number;
    height: number;
    points?: [number, number][]; // relative coordinates for pencil
    text?: string;
    strokeColor: string;
    fillColor?: string;
    strokeWidth: number;
    fontSize?: number;
    fontFamily?: string;
}

interface RemoteCursor {
    userId: string;
    name: string;
    color: string;
    x: number;
    y: number;
}

const STROKE_COLORS = [
    { value: "#1e1e1e", label: "Slate" },
    { value: "#e63946", label: "Red" },
    { value: "#1d3557", label: "Blue" },
    { value: "#2a9d8f", label: "Green" },
    { value: "#f4a261", label: "Yellow" },
    { value: "#8338ec", label: "Purple" }
];

const FILL_COLORS = [
    { value: "transparent", label: "Transparent" },
    { value: "rgba(230, 57, 70, 0.15)", label: "Red Light" },
    { value: "rgba(29, 53, 87, 0.15)", label: "Blue Light" },
    { value: "rgba(42, 157, 143, 0.15)", label: "Green Light" },
    { value: "rgba(244, 162, 97, 0.15)", label: "Yellow Light" },
    { value: "rgba(131, 56, 236, 0.15)", label: "Purple Light" }
];

export const Notes = memo(({ roomId, updateNote }: Props) => {
    const dispatch = useDispatch();
    const { content, isDirty, isSaving, showHistory } = useSelector((s: RootState) => s.notes);
    const user = useSelector((s: RootState) => s.user.data);

    // Whiteboard specific states
    const [tool, setTool] = useState<WhiteboardElement["type"] | "select" | "eraser">("pencil");
    const [strokeColor, setStrokeColor] = useState("#e63946");
    const [fillColor, setFillColor] = useState("transparent");
    const [strokeWidth, setStrokeWidth] = useState(3);
    const [fontSize, setFontSize] = useState(20);

    const [elements, setElements] = useState<WhiteboardElement[]>([]);
    const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
    const [history, setHistory] = useState<WhiteboardElement[][]>([]);
    const [historyIndex, setHistoryIndex] = useState(-1);

    // Text typing states
    const [textInput, setTextInput] = useState({ id: "", x: 0, y: 0, text: "" });
    const [isWriting, setIsWriting] = useState(false);

    // Multiplayer cursors
    const [remoteCursors, setRemoteCursors] = useState<Record<string, RemoteCursor>>({});

    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const textareaRef = useRef<HTMLTextAreaElement | null>(null);
    const isDrawing = useRef(false);
    const currentDrawingElement = useRef<WhiteboardElement | null>(null);
    const dragStartOffset = useRef({ x: 0, y: 0 });


    useEffect(() => {
        if (isWriting && textareaRef.current) {
            textareaRef.current.focus();
            const len = textareaRef.current.value.length;
            textareaRef.current.setSelectionRange(len, len);
        }
    }, [isWriting]);

    // Helper to generate cursor random colors
    const getCursorColor = (id: string) => {
        const colors = ["#e63946", "#f4a261", "#2a9d8f", "#1d3557", "#8338ec", "#ff006e", "#3a86c8"];
        let hash = 0;
        for (let i = 0; i < id.length; i++) {
            hash = id.charCodeAt(i) + ((hash << 5) - hash);
        }
        return colors[Math.abs(hash) % colors.length];
    };

    // Parse note content string into whiteboard elements
    const parseContent = (contentString: string): WhiteboardElement[] => {
        if (!contentString) return [];
        try {
            const parsed = JSON.parse(contentString);
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            // Legacy text fallback: convert legacy note to a single Text Element on whiteboard
            return [
                {
                    id: "legacy-text",
                    type: "text",
                    x: 40,
                    y: 40,
                    width: 400,
                    height: 100,
                    text: contentString,
                    strokeColor: "#1e1e1e",
                    strokeWidth: 1,
                    fontSize: 16,
                    fontFamily: "sans-serif"
                }
            ];
        }
    };

    // Initialize/Sync content from Redux
    useEffect(() => {
        if (!isDrawing.current && !isWriting) {
            const parsed = parseContent(content);
            setElements(parsed);
        }
    }, [content, isWriting]);

    // Handle incoming Socket cursor events
    useEffect(() => {
        const socket = getSocket();

        const handleCursorUpdate = ({ userId, userData, position }: any) => {
            if (userId === user?._id || !position) return;
            setRemoteCursors((prev) => ({
                ...prev,
                [userId]: {
                    userId,
                    name: userData?.name || "Anonymous",
                    color: getCursorColor(userId),
                    x: position.x,
                    y: position.y
                }
            }));
        };

        const handlePresenceLeft = ({ userId }: any) => {
            setRemoteCursors((prev) => {
                const updated = { ...prev };
                delete updated[userId];
                return updated;
            });
        };

        socket.on("notes:cursor:update", handleCursorUpdate);
        socket.on("presence:left", handlePresenceLeft);

        return () => {
            socket.off("notes:cursor:update", handleCursorUpdate);
            socket.off("presence:left", handlePresenceLeft);
        };
    }, [user]);

    // Adjust canvas dimensions and render elements
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const resizeObserver = new ResizeObserver((entries) => {
            for (const entry of entries) {
                const { width, height } = entry.contentRect;
                canvas.width = width;
                canvas.height = height;
                render();
            }
        });

        if (canvas.parentElement) {
            resizeObserver.observe(canvas.parentElement);
        }

        return () => resizeObserver.disconnect();
    }, [elements, selectedElementId]);

    // Redraw canvas
    const render = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Draw dotted background grid
        const gridGap = 20;
        const isDark = document.documentElement.classList.contains("dark");
        ctx.fillStyle = isDark ? "rgba(255, 255, 255, 0.05)" : "rgba(0, 0, 0, 0.06)";
        
        for (let x = 0; x < canvas.width; x += gridGap) {
            for (let y = 0; y < canvas.height; y += gridGap) {
                ctx.beginPath();
                ctx.arc(x, y, 1, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        // Draw elements
        const listToDraw = currentDrawingElement.current 
            ? [...elements, currentDrawingElement.current] 
            : elements;

        listToDraw.forEach((el) => {
            ctx.strokeStyle = el.strokeColor;
            ctx.lineWidth = el.strokeWidth;
            ctx.fillStyle = el.fillColor || "transparent";
            ctx.lineCap = "round";
            ctx.lineJoin = "round";

            if (el.type === "rectangle") {
                ctx.beginPath();
                ctx.rect(el.x, el.y, el.width, el.height);
                ctx.stroke();
                if (el.fillColor && el.fillColor !== "transparent") ctx.fill();
            } else if (el.type === "ellipse") {
                ctx.beginPath();
                const rx = Math.abs(el.width / 2);
                const ry = Math.abs(el.height / 2);
                const cx = el.x + el.width / 2;
                const cy = el.y + el.height / 2;
                ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
                ctx.stroke();
                if (el.fillColor && el.fillColor !== "transparent") ctx.fill();
            } else if (el.type === "line") {
                ctx.beginPath();
                ctx.moveTo(el.x, el.y);
                ctx.lineTo(el.x + el.width, el.y + el.height);
                ctx.stroke();
            } else if (el.type === "pencil") {
                if (el.points && el.points.length > 0) {
                    ctx.beginPath();
                    ctx.moveTo(el.x + el.points[0][0], el.y + el.points[0][1]);
                    for (let i = 1; i < el.points.length; i++) {
                        ctx.lineTo(el.x + el.points[i][0], el.y + el.points[i][1]);
                    }
                    ctx.stroke();
                }
            } else if (el.type === "text") {
                if (el.text) {
                    const font = el.fontSize || 16;
                    ctx.font = `500 ${font}px Outfit, Inter, sans-serif`;
                    ctx.fillStyle = el.strokeColor;
                    const lines = el.text.split("\n");
                    lines.forEach((line, index) => {
                        ctx.fillText(line, el.x, el.y + (font * 0.9) + (index * font * 1.2));
                    });
                }
            }

            // Draw selection outlines
            if (el.id === selectedElementId) {
                ctx.strokeStyle = "rgba(108, 99, 255, 0.6)";
                ctx.lineWidth = 1;
                ctx.setLineDash([6, 6]);
                ctx.beginPath();
                
                if (el.type === "pencil" && el.points) {
                    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
                    el.points.forEach(([px, py]) => {
                        const absX = el.x + px;
                        const absY = el.y + py;
                        minX = Math.min(minX, absX);
                        minY = Math.min(minY, absY);
                        maxX = Math.max(maxX, absX);
                        maxY = Math.max(maxY, absY);
                    });
                    ctx.rect(minX - 4, minY - 4, (maxX - minX) + 8, (maxY - minY) + 8);
                } else if (el.type === "text") {
                    const fs = el.fontSize || 16;
                    const w = (el.text ?? "").length * (fs * 0.6);
                    ctx.rect(el.x - 4, el.y - 4, w + 8, fs + 8);
                } else {
                    const lx = el.width >= 0 ? el.x : el.x + el.width;
                    const ty = el.height >= 0 ? el.y : el.y + el.height;
                    ctx.rect(lx - 4, ty - 4, Math.abs(el.width) + 8, Math.abs(el.height) + 8);
                }
                ctx.stroke();
                ctx.setLineDash([]);
            }
        });
    };

    // Select shape detection
    const isWithinElement = (x: number, y: number, el: WhiteboardElement) => {
        if (el.type === "rectangle" || el.type === "ellipse" || el.type === "line") {
            const minX = Math.min(el.x, el.x + el.width);
            const maxX = Math.max(el.x, el.x + el.width);
            const minY = Math.min(el.y, el.y + el.height);
            const maxY = Math.max(el.y, el.y + el.height);
            return x >= minX && x <= maxX && y >= minY && y <= maxY;
        }
        if (el.type === "text") {
            const fs = el.fontSize || 16;
            const w = (el.text ?? "").length * (fs * 0.6);
            return x >= el.x && x <= el.x + w && y >= el.y && y <= el.y + fs;
        }
        if (el.type === "pencil" && el.points) {
            return el.points.some(([px, py]) => {
                const absX = el.x + px;
                const absY = el.y + py;
                return Math.hypot(absX - x, absY - y) < 12;
            });
        }
        return false;
    };

    // Canvas coordinate calculators
    const getCanvasCoordinates = (e: React.MouseEvent<HTMLCanvasElement>): Point => {
        const canvas = canvasRef.current;
        if (!canvas) return { x: 0, y: 0 };
        const rect = canvas.getBoundingClientRect();
        return {
            x: e.clientX - rect.left,
            y: e.clientY - rect.top
        };
    };

    // MouseDown event logic
    const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
        const coords = getCanvasCoordinates(e);

        if (isWriting) {
            // Textarea is blurring and will save, let's schedule the next text placement if tool is still text
            if (tool === "text") {
                const textId = `text-${Date.now()}`;
                setTimeout(() => {
                    setTextInput({ id: textId, x: coords.x, y: coords.y - 12, text: "" });
                    setIsWriting(true);
                }, 50);
            }
            return;
        }

        isDrawing.current = true;

        if (tool === "select") {
            // Traverse reverse to select top element
            const clicked = [...elements].reverse().find((el) => isWithinElement(coords.x, coords.y, el));
            if (clicked) {
                setSelectedElementId(clicked.id);
                dragStartOffset.current = {
                    x: coords.x - clicked.x,
                    y: coords.y - clicked.y
                };
            } else {
                setSelectedElementId(null);
            }
        } else if (tool === "eraser") {
            const clicked = [...elements].reverse().find((el) => isWithinElement(coords.x, coords.y, el));
            if (clicked) {
                const updated = elements.filter((el) => el.id !== clicked.id);
                updateWhiteboardState(updated);
            }
        } else if (tool === "text") {
            e.preventDefault();
            setIsWriting(true);
            const textId = `text-${Date.now()}`;
            setTextInput({ id: textId, x: coords.x, y: coords.y - 12, text: "" });
            setSelectedElementId(null);
        } else {
            // Draw shapes
            setSelectedElementId(null);
            const newElement: WhiteboardElement = {
                id: `el-${Date.now()}`,
                type: tool as any,
                x: coords.x,
                y: coords.y,
                width: 0,
                height: 0,
                strokeColor,
                fillColor: tool === "rectangle" || tool === "ellipse" ? fillColor : "transparent",
                strokeWidth,
                fontSize,
                points: tool === "pencil" ? [[0, 0]] : undefined
            };
            currentDrawingElement.current = newElement;
            render();
        }
    };

    // MouseMove event logic
    const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
        const coords = getCanvasCoordinates(e);
        
        // Emit cursor position over socket
        const socket = getSocket();
        if (socket.connected && user) {
            const userData = { name: `${user.fullName.firstName} ${user.fullName.lastName}` };
            socket.emit("notes:cursor", { roomId, position: coords, userData });
        }

        if (!isDrawing.current) return;

        if (tool === "select" && selectedElementId) {
            // Moving shape
            setElements((prev) =>
                prev.map((el) => {
                    if (el.id === selectedElementId) {
                        return {
                            ...el,
                            x: coords.x - dragStartOffset.current.x,
                            y: coords.y - dragStartOffset.current.y
                        };
                    }
                    return el;
                })
            );
        } else if (currentDrawingElement.current) {
            const el = currentDrawingElement.current;
            if (el.type === "pencil") {
                const relativeX = coords.x - el.x;
                const relativeY = coords.y - el.y;
                el.points = [...(el.points || []), [relativeX, relativeY]];
            } else {
                el.width = coords.x - el.x;
                el.height = coords.y - el.y;
            }
            render();
        }
    };

    // MouseUp event logic
    const handleMouseUp = () => {
        isDrawing.current = false;

        if (tool === "select" && selectedElementId) {
            // Finish drag
            updateWhiteboardState(elements);
        } else if (currentDrawingElement.current) {
            const finished = currentDrawingElement.current;
            currentDrawingElement.current = null;
            // Clean paths
            if (finished.type === "pencil" && finished.points && finished.points.length <= 1) {
                render();
                return;
            }
            const updated = [...elements, finished];
            updateWhiteboardState(updated);
        }
    };

    // Textarea submit logic
    const handleTextSubmit = () => {
        if (!textInput.text.trim()) {
            setIsWriting(false);
            return;
        }

        const newTextElement: WhiteboardElement = {
            id: textInput.id,
            type: "text",
            x: textInput.x,
            y: textInput.y,
            width: textInput.text.length * (fontSize * 0.6),
            height: fontSize,
            text: textInput.text,
            strokeColor,
            strokeWidth,
            fontSize,
            fontFamily: "Outfit, sans-serif"
        };

        const updated = [...elements, newTextElement];
        setIsWriting(false);
        updateWhiteboardState(updated);
    };

    // Whiteboard state syncer (broadcasts + Redux store updates)
    const updateWhiteboardState = (newElements: WhiteboardElement[]) => {
        setElements(newElements);
        const serialized = JSON.stringify(newElements);
        dispatch(localEdit(serialized));
        
        // Sync and push history
        updateNote(serialized);

        const newHistory = history.slice(0, historyIndex + 1);
        setHistory([...newHistory, newElements]);
        setHistoryIndex(newHistory.length);
    };

    // Undo action
    const handleUndo = () => {
        if (historyIndex > 0) {
            const index = historyIndex - 1;
            setHistoryIndex(index);
            const prevElements = history[index];
            setElements(prevElements);
            const serialized = JSON.stringify(prevElements);
            dispatch(localEdit(serialized));
            updateNote(serialized);
        } else if (historyIndex === 0) {
            setHistoryIndex(-1);
            setElements([]);
            dispatch(localEdit(""));
            updateNote("");
        }
    };

    // Redo action
    const handleRedo = () => {
        if (historyIndex < history.length - 1) {
            const index = historyIndex + 1;
            setHistoryIndex(index);
            const nextElements = history[index];
            setElements(nextElements);
            const serialized = JSON.stringify(nextElements);
            dispatch(localEdit(serialized));
            updateNote(serialized);
        }
    };

    // Trash action
    const handleClearCanvas = () => {
        if (confirm("Are you sure you want to clear the whiteboard?")) {
            updateWhiteboardState([]);
            setSelectedElementId(null);
        }
    };

    const handleManualSave = async () => {
        dispatch(setIsSaving(true));
        try {
            await notesApi.post(`/api/notes/${roomId}/save`, { content: JSON.stringify(elements) });
            toast.success("Whiteboard snapshot created");
        } catch {
            toast.error("Failed to save snapshot");
        } finally {
            dispatch(setIsSaving(false));
        }
    };

    const handleExport = (format: "md" | "pdf" | "svg" | "json") => {
        window.open(
            `${process.env.NEXT_PUBLIC_NOTES_URL}/api/notes/${roomId}/export?format=${format}`,
            "_blank"
        );
    };

    return (
        <div className="flex flex-col h-full bg-slate-900/5 dark:bg-slate-950/20 relative overflow-hidden select-none">
            {/* Toolbar Header */}
            <motion.div 
                initial={{ y: -10, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                className="flex items-center justify-between px-4 py-2.5 border-b border-[var(--border)] bg-[var(--bg-elevated)]/50 backdrop-blur-sm shrink-0 z-10"
            >
                <div className="flex items-center gap-3">
                    <div className="p-1.5 rounded-lg bg-[var(--accent-soft)]">
                        <FileText size={16} className="text-[var(--accent)]" />
                    </div>
                    <div className="flex flex-col">
                        <span className="text-[11px] font-bold text-[var(--text)] uppercase tracking-wider">Whiteboard</span>
                        <div className="flex items-center gap-2">
                            <AnimatePresence mode="wait">
                                {isSaving ? (
                                    <motion.div 
                                        key="saving"
                                        initial={{ opacity: 0, scale: 0.8 }}
                                        animate={{ opacity: 1, scale: 1 }}
                                        exit={{ opacity: 0, scale: 0.8 }}
                                        className="flex items-center gap-1.5"
                                    >
                                        <Loader2 size={10} className="text-[var(--accent)] animate-spin" />
                                        <span className="text-[9px] font-bold text-[var(--accent)] uppercase tracking-tighter">Syncing...</span>
                                    </motion.div>
                                ) : isDirty ? (
                                    <motion.div 
                                        key="dirty"
                                        initial={{ opacity: 0, scale: 0.8 }}
                                        animate={{ opacity: 1, scale: 1 }}
                                        exit={{ opacity: 0, scale: 0.8 }}
                                        className="flex items-center gap-1.5"
                                    >
                                        <Sparkles size={10} className="text-[var(--amber)] animate-pulse" />
                                        <span className="text-[9px] font-bold text-[var(--amber)] uppercase tracking-tighter">Drafting</span>
                                    </motion.div>
                                ) : (
                                    <motion.div 
                                        key="saved"
                                        initial={{ opacity: 0, scale: 0.8 }}
                                        animate={{ opacity: 1, scale: 1 }}
                                        exit={{ opacity: 0, scale: 0.8 }}
                                        className="flex items-center gap-1.5"
                                    >
                                        <Check size={10} className="text-[var(--green)]" />
                                        <span className="text-[9px] font-bold text-[var(--green)] uppercase tracking-tighter">Synced</span>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>
                    </div>
                </div>
                
                <div className="flex items-center gap-1">
                    <button 
                        onClick={() => dispatch(toggleHistory())}
                        title="Version History"
                        className="p-2 rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--accent)] transition-all active:scale-95"
                    >
                        <History size={16} />
                    </button>
                    
                    <div className="w-[1px] h-4 bg-[var(--border)] mx-1 opacity-50" />

                    <div className="flex items-center bg-[var(--bg-surface)] rounded-xl border border-[var(--border)] p-0.5 shadow-sm text-[10px] font-bold overflow-hidden">
                        <button 
                            onClick={() => handleExport("md")}
                            title="Export text elements as MD"
                            className="p-1 px-1.5 rounded text-[var(--text-muted)] hover:text-[var(--accent)] hover:bg-[var(--accent-soft)] transition-all"
                        >
                            MD
                        </button>
                        <div className="w-[1px] h-3 bg-[var(--border)] opacity-30" />
                        <button 
                            onClick={() => handleExport("pdf")}
                            title="Export as vector PDF"
                            className="p-1 px-1.5 rounded text-[var(--text-muted)] hover:text-[var(--accent)] hover:bg-[var(--accent-soft)] transition-all"
                        >
                            PDF
                        </button>
                        <div className="w-[1px] h-3 bg-[var(--border)] opacity-30" />
                        <button 
                            onClick={() => handleExport("svg")}
                            title="Export as vector SVG"
                            className="p-1 px-1.5 rounded text-[var(--text-muted)] hover:text-[var(--accent)] hover:bg-[var(--accent-soft)] transition-all"
                        >
                            SVG
                        </button>
                        <div className="w-[1px] h-3 bg-[var(--border)] opacity-30" />
                        <button 
                            onClick={() => handleExport("json")}
                            title="Export drawing JSON data"
                            className="p-1 px-1.5 rounded text-[var(--text-muted)] hover:text-[var(--accent)] hover:bg-[var(--accent-soft)] transition-all"
                        >
                            JSON
                        </button>
                    </div>

                    <Button 
                        size="sm" 
                        variant="primary" 
                        onClick={handleManualSave}
                        loading={isSaving}
                        className="ml-1 h-8 text-[10px] px-3 font-bold uppercase tracking-wider rounded-xl shadow-lg shadow-[var(--accent)]/10"
                    >
                        Save
                    </Button>
                </div>
            </motion.div>

            {/* Version History Sidebar */}
            <AnimatePresence>
                {showHistory && (
                    <motion.div
                        initial={{ x: "100%" }}
                        animate={{ x: 0 }}
                        exit={{ x: "100%" }}
                        transition={{ type: "spring", damping: 25, stiffness: 200 }}
                        className="absolute inset-0 z-20"
                    >
                        <VersionHistory 
                            roomId={roomId} 
                            onRestore={(newContent) => {
                                const parsed = parseContent(newContent);
                                setElements(parsed);
                            }} 
                        />
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Main Interactive Workspace Area */}
            <div className="flex-1 relative bg-white dark:bg-slate-900 overflow-hidden cursor-crosshair">
                <canvas 
                    ref={canvasRef}
                    onMouseDown={handleMouseDown}
                    onMouseMove={handleMouseMove}
                    onMouseUp={handleMouseUp}
                    className="absolute inset-0 w-full h-full block"
                />

                {/* Floating Tools Toolbar */}
                <div className="absolute top-4 left-1/2 transform -translate-x-1/2 flex items-center gap-1.5 bg-slate-900/90 dark:bg-slate-950/90 border border-slate-700/50 backdrop-blur-md px-3 py-1.5 rounded-2xl shadow-xl z-10">
                    <button 
                        onClick={() => setTool("select")}
                        title="Select Shape (V)"
                        className={cn("p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-all", tool === "select" && "text-indigo-400 bg-slate-800 shadow-inner")}
                    >
                        <MousePointer2 size={16} />
                    </button>
                    <button 
                        onClick={() => setTool("pencil")}
                        title="Freehand Draw (P)"
                        className={cn("p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-all", tool === "pencil" && "text-indigo-400 bg-slate-800 shadow-inner")}
                    >
                        <Pencil size={16} />
                    </button>
                    <button 
                        onClick={() => setTool("line")}
                        title="Line (L)"
                        className={cn("p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-all", tool === "line" && "text-indigo-400 bg-slate-800 shadow-inner")}
                    >
                        <Minus size={16} />
                    </button>
                    <button 
                        onClick={() => setTool("rectangle")}
                        title="Rectangle (R)"
                        className={cn("p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-all", tool === "rectangle" && "text-indigo-400 bg-slate-800 shadow-inner")}
                    >
                        <Square size={16} />
                    </button>
                    <button 
                        onClick={() => setTool("ellipse")}
                        title="Circle / Ellipse (O)"
                        className={cn("p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-all", tool === "ellipse" && "text-indigo-400 bg-slate-800 shadow-inner")}
                    >
                        <Circle size={16} />
                    </button>
                    <button 
                        onClick={() => setTool("text")}
                        title="Add Text (T)"
                        className={cn("p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-all", tool === "text" && "text-indigo-400 bg-slate-800 shadow-inner")}
                    >
                        <Type size={16} />
                    </button>
                    <button 
                        onClick={() => setTool("eraser")}
                        title="Erase Shape (E)"
                        className={cn("p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-all", tool === "eraser" && "text-indigo-400 bg-slate-800 shadow-inner")}
                    >
                        <Eraser size={16} />
                    </button>

                    <div className="w-[1px] h-5 bg-slate-800 mx-1.5" />

                    {/* Undo/Redo/Trash */}
                    <button 
                        onClick={handleUndo}
                        disabled={historyIndex < 0}
                        title="Undo (Ctrl+Z)"
                        className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-all disabled:opacity-30 disabled:hover:bg-transparent"
                    >
                        <Undo2 size={16} />
                    </button>
                    <button 
                        onClick={handleRedo}
                        disabled={historyIndex >= history.length - 1}
                        title="Redo (Ctrl+Y)"
                        className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-all disabled:opacity-30 disabled:hover:bg-transparent"
                    >
                        <Redo2 size={16} />
                    </button>
                    <button 
                        onClick={handleClearCanvas}
                        title="Clear Canvas"
                        className="p-2 rounded-xl text-rose-400 hover:text-rose-200 hover:bg-slate-800 transition-all"
                    >
                        <Trash2 size={16} />
                    </button>
                </div>

                {/* Floating Properties Panel */}
                <div className="absolute top-20 left-4 bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 backdrop-blur-md p-4 rounded-2xl shadow-xl flex flex-col gap-3.5 z-10 w-44">
                    {/* Stroke Color */}
                    <div className="flex flex-col gap-1.5">
                        <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wide">Stroke Color</span>
                        <div className="grid grid-cols-6 gap-1">
                            {STROKE_COLORS.map((col) => (
                                <button
                                    key={col.value}
                                    onClick={() => {
                                        setStrokeColor(col.value);
                                        if (selectedElementId) {
                                            setElements((prev) => prev.map((el) => el.id === selectedElementId ? { ...el, strokeColor: col.value } : el));
                                            updateWhiteboardState(elements.map((el) => el.id === selectedElementId ? { ...el, strokeColor: col.value } : el));
                                        }
                                    }}
                                    style={{ backgroundColor: col.value }}
                                    title={col.label}
                                    className={cn(
                                        "h-5 w-5 rounded-md border border-slate-300 dark:border-slate-700 hover:scale-110 active:scale-95 transition-all cursor-pointer",
                                        strokeColor === col.value && "ring-2 ring-indigo-500 ring-offset-2 dark:ring-offset-slate-900"
                                    )}
                                />
                            ))}
                        </div>
                    </div>

                    {/* Fill Color */}
                    {(tool === "rectangle" || tool === "ellipse" || (selectedElementId && ["rectangle", "ellipse"].includes(elements.find(e => e.id === selectedElementId)?.type || ""))) && (
                        <div className="flex flex-col gap-1.5">
                            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wide">Fill Color</span>
                            <div className="grid grid-cols-6 gap-1">
                                {FILL_COLORS.map((col) => (
                                    <button
                                        key={col.value}
                                        onClick={() => {
                                            setFillColor(col.value);
                                            if (selectedElementId) {
                                                setElements((prev) => prev.map((el) => el.id === selectedElementId ? { ...el, fillColor: col.value } : el));
                                                updateWhiteboardState(elements.map((el) => el.id === selectedElementId ? { ...el, fillColor: col.value } : el));
                                            }
                                        }}
                                        style={{ backgroundColor: col.value === "transparent" ? undefined : col.value }}
                                        title={col.label}
                                        className={cn(
                                            "h-5 w-5 rounded-md border border-slate-300 dark:border-slate-700 hover:scale-110 active:scale-95 transition-all cursor-pointer flex items-center justify-center overflow-hidden",
                                            col.value === "transparent" && "bg-slate-100 dark:bg-slate-800 text-slate-400 text-[8px] font-black",
                                            fillColor === col.value && "ring-2 ring-indigo-500 ring-offset-2 dark:ring-offset-slate-900"
                                        )}
                                    >
                                        {col.value === "transparent" && "/"}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Stroke Width */}
                    {tool !== "text" && (
                        <div className="flex flex-col gap-1">
                            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wide">Stroke Width</span>
                            <div className="flex gap-2 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
                                {[2, 4, 8].map((w) => (
                                    <button
                                        key={w}
                                        onClick={() => {
                                            setStrokeWidth(w);
                                            if (selectedElementId) {
                                                setElements((prev) => prev.map((el) => el.id === selectedElementId ? { ...el, strokeWidth: w } : el));
                                                updateWhiteboardState(elements.map((el) => el.id === selectedElementId ? { ...el, strokeWidth: w } : el));
                                            }
                                        }}
                                        className={cn(
                                            "flex-1 text-[10px] py-1 font-bold rounded-md text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 cursor-pointer",
                                            strokeWidth === w && "bg-white dark:bg-slate-700 text-indigo-500 dark:text-white shadow-sm"
                                        )}
                                    >
                                        {w === 2 ? "Thin" : w === 4 ? "Medium" : "Thick"}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Font Size */}
                    {(tool === "text" || (selectedElementId && elements.find(e => e.id === selectedElementId)?.type === "text")) && (
                        <div className="flex flex-col gap-1">
                            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wide">Font Size</span>
                            <div className="flex gap-2 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
                                {[16, 20, 28].map((fs) => (
                                    <button
                                        key={fs}
                                        onClick={() => {
                                            setFontSize(fs);
                                            if (selectedElementId) {
                                                setElements((prev) => prev.map((el) => el.id === selectedElementId ? { ...el, fontSize: fs } : el));
                                                updateWhiteboardState(elements.map((el) => el.id === selectedElementId ? { ...el, fontSize: fs } : el));
                                            }
                                        }}
                                        className={cn(
                                            "flex-1 text-[10px] py-1 font-bold rounded-md text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 cursor-pointer",
                                            fontSize === fs && "bg-white dark:bg-slate-700 text-indigo-500 dark:text-white shadow-sm"
                                        )}
                                    >
                                        {fs === 16 ? "S" : fs === 20 ? "M" : "L"}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* Inline Text Input overlay for drawing Text */}
                {isWriting && (
                    <textarea
                        ref={textareaRef}
                        className="select-text"
                        autoFocus
                        value={textInput.text}
                        onChange={(e) => setTextInput((prev) => ({ ...prev, text: e.target.value }))}
                        onBlur={handleTextSubmit}
                        onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                handleTextSubmit();
                            }
                        }}
                        style={{
                            position: "absolute",
                            top: `${textInput.y}px`,
                            left: `${textInput.x}px`,
                            font: `500 ${fontSize}px Outfit, Inter, sans-serif`,
                            color: strokeColor,
                            background: "transparent",
                            border: "1px dashed #6C63FF",
                            outline: "none",
                            resize: "both",
                            padding: "4px",
                            margin: 0,
                            lineHeight: "1.2",
                            overflow: "hidden",
                            minWidth: "200px",
                            zIndex: 50,
                            pointerEvents: "auto",
                            userSelect: "text",
                            WebkitUserSelect: "text"
                        }}
                    />
                )}

                {/* Real-time Multiplayer Cursors Overlay */}
                <div className="absolute inset-0 pointer-events-none overflow-hidden z-20">
                    {Object.values(remoteCursors).map((cur) => (
                        <div 
                            key={cur.userId}
                            style={{ 
                                position: "absolute", 
                                left: `${cur.x}px`, 
                                top: `${cur.y}px`,
                                transform: "translate(-2px, -2px)",
                                transition: "all 0.1s cubic-bezier(0.1, 0.8, 0.25, 1)"
                            }}
                            className="flex flex-col items-start gap-1"
                        >
                            <MousePointer2 
                                size={14} 
                                style={{ fill: cur.color, color: cur.color }}
                                className="drop-shadow-sm rotate-[-15deg]"
                            />
                            <span 
                                style={{ backgroundColor: cur.color }}
                                className="text-[9px] font-bold text-white px-1.5 py-0.5 rounded-md shadow-md leading-none max-w-[100px] truncate"
                            >
                                {cur.name}
                            </span>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
});

Notes.displayName = "Notes";
