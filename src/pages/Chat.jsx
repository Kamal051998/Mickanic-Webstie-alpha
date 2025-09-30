
import React, { useState, useEffect, useRef } from "react";
import { User } from "@/api/entities";
import { Listing } from "@/api/entities";
import { ChatMessage } from "@/api/entities";
import { ProfessionalProfile } from "@/api/entities";
import { LeadCharge } from "@/api/entities";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ArrowLeft, Send, AlertTriangle, User as UserIcon, Paperclip, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { format } from "date-fns";
import { UploadFile } from "@/api/integrations";

const buildThreadId = (listingId, customerId, proId) => {
  if (!listingId || !customerId || !proId) return null;
  return `${listingId}__${customerId}__${proId}`;
};

const parseThreadId = (threadId) => {
  if (!threadId) return null;
  const parts = threadId.split("__");
  return parts.length === 3 ? { listingId: parts[0], customerId: parts[1], proId: parts[2] } : null;
};


export default function Chat() {
  const urlParams = new URLSearchParams(window.location.search);
  const paramThreadId = urlParams.get("threadId");
  let [listingId, setListingId] = useState(urlParams.get("listingId"));
  const paramProfessionalId = urlParams.get("professionalId");

  const [me, setMe] = useState(null);
  const [listing, setListing] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [gate, setGate] = useState({ checking: true, blocked: true, listingId: null });
  const messagesEndRef = useRef(null);
  const [isSending, setIsSending] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef(null);

  // New state for other participant's info
  const [otherUser, setOtherUser] = useState(null);
  const [otherUserProfile, setOtherUserProfile] = useState(null);

  // Keep track of participants
  const [customerId, setCustomerId] = useState(null);
  const [proId, setProId] = useState(null);
  const [threadId, setThreadId] = useState(null);

  // Resolve base participants and listing
  useEffect(() => {
    const init = async () => {
      try {
        setLoading(true);
        setError("");

        const u = await User.me().catch(() => null);
        setMe(u);

        let parsed = parseThreadId(paramThreadId);
        let lId = listingId || parsed?.listingId || null;
        let cId = parsed?.customerId || null;
        let pId = parsed?.proId || null;

        if (!lId) {
          throw new Error("Missing listing id.");
        }
        setListingId(lId);

        let lst = null;
        if (lId) {
          const lArr = await Listing.filter({ id: lId }).catch(() => []);
          lst = Array.isArray(lArr) && lArr[0] ? lArr[0] : null;
        }
        setListing(lst);
        if (!cId && lst?.customer) cId = lst.customer;

        if (!pId) {
          if (u?.mickanicRole === "registered_mickanic") {
            pId = u.id;
          } else {
            pId = paramProfessionalId || lst?.assignedPro || null;
          }
        }

        // If I'm the pro, the customer can't be me.
        if (u?.mickanicRole === "registered_mickanic" && cId === u.id) {
          cId = null; // force re-inference
        }
        // If I'm the customer, the pro can't be me.
        if (u?.mickanicRole === "mickanic_customer" && pId === u.id) {
          pId = null; // force re-inference
        }

        if (!cId || !pId) {
          let allByListing = await ChatMessage.filter({ listingId: lId }).catch(() => []);
          allByListing = Array.isArray(allByListing) ? allByListing : [];
          if (allByListing.length > 0 && u) {
            const myKeys = [u.id, u.email].filter(Boolean);
            const sample = allByListing[0];
            const candidates = new Set([
            sample?.senderId,
            sample?.receiverId,
            ...allByListing.map((m) => m?.senderId),
            ...allByListing.map((m) => m?.receiverId)].
            filter(Boolean));
            let inferredOther = null;
            for (const id of candidates) {
              if (!myKeys.includes(id)) {inferredOther = id;break;}
            }
            if (u.mickanicRole === "registered_mickanic") {
              pId = u.id;
              cId = cId || inferredOther;
            } else {
              cId = u.id;
              pId = pId || inferredOther;
            }
          }
        }

        setCustomerId(cId || null);
        setProId(pId || null);

        let tid = paramThreadId || buildThreadId(lId, cId, pId);
        if (!tid) {
          let msgs = await ChatMessage.filter({ listingId: lId }).catch(() => []);
          msgs = Array.isArray(msgs) ? msgs : [];
          const first = msgs[0];
          if (first?.senderId && first?.receiverId) {
            const iAmPro = u?.mickanicRole === "registered_mickanic";
            const inferredCustomer = iAmPro ? first.receiverId : u?.id;
            const inferredPro = iAmPro ? u?.id : first.senderId;
            tid = buildThreadId(lId, inferredCustomer, inferredPro);
          }
        }
        if (tid) setThreadId(tid);

        // Load other user's profile for header
        if (u && cId && pId) {
          const otherUserId = u.mickanicRole === "registered_mickanic" ? cId : pId;
          if (otherUserId) {
            const userArr = await User.filter({ id: otherUserId }).catch(() => []);
            if (userArr && userArr[0]) {
              const other = userArr[0];
              setOtherUser(other);
              if (other && u.mickanicRole !== 'registered_mickanic') {
                const profileArr = await ProfessionalProfile.filter({ userId: other.id }).catch(() => []);
                if (profileArr && profileArr[0]) {
                  setOtherUserProfile(profileArr[0]);
                }
              }
            }
          }
        }

        if (u?.mickanicRole === "registered_mickanic") {
          let charges = await LeadCharge.filter({ listingId: lId, proId: u.id }).catch(() => []);
          if ((!charges || charges.length === 0) && u.email) {
            const byEmail = await LeadCharge.filter({ listingId: lId, proId: u.email }).catch(() => []);
            charges = Array.isArray(byEmail) ? byEmail : [];
          }
          const isPaid = Array.isArray(charges) && charges.some((c) => c.status === "paid");
          setGate({ checking: false, blocked: !isPaid, listingId: lId });
        } else {
          setGate({ checking: false, blocked: false, listingId: lId });
        }

        if (lst?.title) {
          document.title = `${lst.title} - Chat | Mickanic`;
        } else {
          document.title = `Chat - Mickanic`;
        }
      } catch (e) {
        if ((e?.message || "").includes("Missing listing id.")) {
          setError("Could not load chat: listing ID is missing from the URL.");
        } else {
          setError(`An error occurred: ${e.message}`);
        }
      } finally {
        setLoading(false);
      }
    };
    init();
  }, [paramThreadId, listingId, paramProfessionalId]);

  useEffect(() => {
    if (!threadId || gate.blocked) return;

    const poll = async () => {
      try {
        const newMessages = await ChatMessage.filter({ threadId }, "-created_date", 50);

        if (Array.isArray(newMessages) && newMessages.length > 0) {
          setMessages((prevMessages) => {
            const existingIds = new Set(prevMessages.map((m) => m.id));
            const uniqueNewMessages = newMessages.filter((m) => !existingIds.has(m.id));
            if (uniqueNewMessages.length === 0) {
              return prevMessages; // No changes, prevent re-render
            }
            const all = [...prevMessages, ...uniqueNewMessages];
            return all.sort((a, b) => new Date(a.created_date) - new Date(b.created_date));
          });
        }

        // Mark as read
        const unread = (Array.isArray(newMessages) ? newMessages : []).filter((m) => m.receiverId === me?.id && !m.isRead);
        if (unread.length > 0) {
          await Promise.all(unread.map((m) => ChatMessage.update(m.id, { isRead: true })));
        }

      } catch (error) {
        console.error("Polling error:", error);
      }
    };

    poll(); // Initial poll
    const intervalId = setInterval(poll, 1000); // Poll every 1 second
    return () => clearInterval(intervalId);
  }, [threadId, me, gate.blocked]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = async () => {
    if (!newMessage.trim() || !threadId || !me || !listingId || !customerId || !proId) return;

    setIsSending(true);
    try {
      const receiverId = me.mickanicRole === 'registered_mickanic' ? customerId : proId;

      const payload = {
        threadId,
        listingId,
        senderId: me.id,
        receiverId,
        message: newMessage.trim(),
        isRead: false,
        messageType: "text",
        attachments: []
      };

      await ChatMessage.create(payload);
      setNewMessage("");
    } catch (error) {
      console.error("Failed to send message:", error);
      setError("Failed to send message. Please try again.");
    } finally {
      setIsSending(false);
    }
  };

  const handleImageSend = async (file) => {
    if (!file || !threadId || !me || !listingId || !customerId || !proId) return;

    setIsUploading(true);
    try {
      const { file_url } = await UploadFile({ file });
      if (!file_url) throw new Error("File upload failed to return a URL.");

      const receiverId = me.mickanicRole === 'registered_mickanic' ? customerId : proId;

      const payload = {
        threadId,
        listingId,
        senderId: me.id,
        receiverId,
        message: `[Image]: ${file.name}`, // Provide context for notifications/previews
        isRead: false,
        messageType: "image",
        attachments: [file_url]
      };

      await ChatMessage.create(payload);

    } catch (error) {
      console.error("Failed to send image:", error);
      setError("Failed to send image. Please try again.");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = ""; // Reset file input
      }
    }
  };

  const handleFileSelect = (event) => {
    const file = event.target.files?.[0];
    if (file) {
      handleImageSend(file);
    }
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  };

  if (loading) {
    return <div className="p-6 text-center">Loading chat...</div>;
  }

  if (error) {
    return <div className="p-6 text-center text-red-600">{error}</div>;
  }

  if (gate.blocked) {
    return (
      <div className="min-h-screen p-6 flex flex-col items-center justify-center text-center">
        <AlertTriangle className="w-12 h-12 text-amber-500 mb-4" />
        <h2 className="text-xl font-bold mb-2">Access Locked</h2>
        <p className="text-gray-600 mb-4">
          You need to unlock this lead to view the chat and contact the customer.
        </p>
        <Link to={createPageUrl(`LeadAccessGate?listingId=${gate.listingId}`)}>
          <Button>Unlock Lead</Button>
        </Link>
      </div>);

  }

  return (
    <div className="flex flex-col h-screen bg-gray-50">
      <div className="flex items-center justify-between gap-3 p-3 border-b bg-white sticky top-0 z-10">
        <div className="flex items-center gap-3 overflow-hidden">
          <Button variant="outline" size="icon" onClick={() => window.history.back()}>
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <div className="flex-1 overflow-hidden">
            <h2 className="font-semibold text-gray-900 truncate">
              {otherUserProfile?.companyName || (otherUser ? `${otherUser.firstName || ''} ${otherUser.lastName || ''}`.trim() : 'Chat')}
            </h2>
            <p className="text-sm text-gray-500 truncate">{listing?.title || "Loading..."}</p>
          </div>
        </div>
        {me?.mickanicRole === 'mickanic_customer' && otherUser && listingId &&
        <Link to={createPageUrl(`ProProfile?userId=${otherUser.id}&listingId=${listingId}`)}>
            <Button variant="outline" size="sm" className="flex-shrink-0">
              <UserIcon className="w-4 h-4 mr-2" />
              View Profile
            </Button>
          </Link>
        }
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((msg, index) => {
          const isMe = msg.senderId === me?.id;
          const senderName = isMe ? me?.firstName : otherUser?.firstName;

          return (
            <div
              key={msg.id || index}
              className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}>

              <div
                className={`max-w-xs md:max-w-md lg:max-w-lg p-3 rounded-lg ${
                isMe ?
                "bg-blue-600 text-white" :
                "bg-white border"}`
                }>

                {!isMe && senderName &&
                <p className="text-xs font-semibold mb-1">{senderName}</p>
                }
                {msg.messageType === 'image' && msg.attachments?.[0] ?
                <a href={msg.attachments[0]} target="_blank" rel="noopener noreferrer">
                    <img src={msg.attachments[0]} alt="Shared media" className="w-full h-auto rounded-md cursor-pointer" />
                  </a> :

                <p className="whitespace-pre-wrap">{msg.message}</p>
                }
                <p className={`text-xs mt-1 ${isMe ? 'text-blue-200' : 'text-gray-500'}`}>
                  {format(new Date(msg.created_date), "p")}
                </p>
              </div>
            </div>);

        })}
        <div ref={messagesEndRef} />
      </div>

      <div className="p-4 bg-white border-t">
        <div className="flex items-center gap-3">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileSelect}
            accept="image/png, image/jpeg, image/gif"
            className="hidden"
            disabled={isUploading} />

          <Button
            variant="outline"
            size="icon"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}>

            {isUploading ?
            <Loader2 className="w-4 h-4 animate-spin" /> :

            <Paperclip className="w-4 h-4" />
            }
          </Button>
          <Textarea
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={isSending ? "Sending message..." : "Type your message..."}
            rows={1}
            className="flex-1 resize-none"
            disabled={isSending || isUploading} />

          <Button onClick={sendMessage} disabled={!newMessage.trim() || isSending || isUploading} className="bg-blue-600 text-slate-50 hover:bg-blue-700 h-10 px-4 py-2">
            <Send className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </div>);

}
