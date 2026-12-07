"use client";

import React from "react";
import { motion, AnimatePresence } from "framer-motion";

export default function DeleteChatModal({
  open,
  modalRef,
  targetName,
  onCancel,
  onConfirm,
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="deleteConfirm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 bg-black/30 backdrop-blur-[2px] flex justify-center items-center z-50"
        >
          <motion.div
            ref={modalRef}
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="bg-[#FDFAF5] border border-[#D6CFBF] rounded-xl shadow-xl w-[90%] max-w-sm p-6 text-center"
          >
            <h2 className="serif text-[1.15rem] text-[#1C1F1A] mb-2">
              Delete chat?
            </h2>
            <p className="text-sm text-[#7A7568] mb-6 leading-relaxed">
              This will delete the chat with{" "}
              <span className="font-medium text-[#1C1F1A]">{targetName}</span>{" "}
              from your view.
            </p>
            <div className="flex justify-center gap-3">
              <button
                type="button"
                onClick={onCancel}
                className="px-4 py-2 rounded-lg border border-[#D6CFBF] bg-[#F3EDE1] text-sm text-[#4A4540] hover:bg-[#EDE7DA] transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={onConfirm}
                className="px-4 py-2 rounded-lg bg-[#B94040] text-white text-sm hover:bg-[#9A3333] transition cursor-pointer border-none"
              >
                Delete
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
