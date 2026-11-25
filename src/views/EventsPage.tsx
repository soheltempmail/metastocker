
import { useState, useEffect } from "react";
import { CalendarDays } from "lucide-react";
import { Input } from "@/components/ui/Input";

export default function EventsPage() {
    const [events, setEvents] = useState<Array<{ id: string; title: string; date: string; fileCount: number }>>([]);
    const [newEventName, setNewEventName] = useState("");

    useEffect(() => {
        const dummyEvents = [
            { id: "1", title: "Project Kickoff", date: "Jan 15, 2024", fileCount: 12 },
            { id: "2", title: "Design Review", date: "Feb 20, 2024", fileCount: 8 },
            { id: "3", title: "Client Presentation", date: "Mar 10, 2024", fileCount: 25 },
        ];
        setEvents(dummyEvents);
    }, []);

    const handleCreateEvent = () => {
        if (!newEventName.trim()) return;
        setEvents(prev => [...prev, { id: String(Date.now()), title: newEventName, date: new Date().toLocaleDateString(), fileCount: 0 }]);
        setNewEventName("");
    };

    return (
        <div className="min-h-0 flex-1 w-full max-w-7xl mx-auto overflow-y-auto p-4 md:p-6">
        <div className="mb-6">
            <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-white">
                <CalendarDays className="h-6 w-6 text-emerald-400" />
                Events
            </h1>
            <p className="mt-1 text-sm text-slate-400">
                Group your media by shoot, client, or deadline.
            </p>
            <Input
                placeholder="Create new event..."
                value={newEventName}
                onChange={(e) => setNewEventName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleCreateEvent()}
                className="flex-1 rounded-md border border-gray-300 dark:border-gray-600 px-3 py-2 focus-outline-none dark:bg-gray-700 text-sm mb-3"
            />
            <button
                onClick={handleCreateEvent}
                className="inline-flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
            >
                + Create Event
            </button>
        </div>

        {events.length === 0 && (
            <div className="mt-6 p-6 rounded-xl bg-white/90 dark:bg-gray-800/50 text-center">
                <svg className="mx-auto h-12 w-12 text-gray-300 dark:text-gray-600 mb-3" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M20 21v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2M6 7l-2 2h8l-2 2" />
                </svg>
                <p className="text-muted-foreground">No events yet. Create one above to get started.</p>
            </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-4">
            {events.map((event) => (
                <div
                    key={event.id}
                    className="group rounded-xl bg-white/90 dark:bg-gray-800/50 overflow-hidden hover:shadow-lg transition-shadow"
                >
                    <div className="p-4">
                        <h3 className="font-medium text-gray-900 dark:text-gray-100 line-clamp-2">{event.title}</h3>
                        <p className="text-sm text-gray-500 dark:text-gray-400 line-clamp-1">
                            {event.date} · {event.fileCount} files
                        </p>
                    </div>
                    <div className="p-2 border-t border-gray-200 dark:border-gray-700/60">
                        <button
                            className="w-full px-3 py-2 text-sm font-medium text-indigo-600 hover:text-indigo-500 group-hover:text-indigo-400 dark:text-indigo-400 dark:hover:text-indigo-300"
                        >
                            Details
                        </button>
                    </div>
                </div>
            ))}
        </div>
        </div>
    );
}