"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2 } from "lucide-react";
export function ToastProvider(){const [message,setMessage]=useState("");useEffect(()=>{const listener=(e:Event)=>{setMessage((e as CustomEvent<string>).detail);window.setTimeout(()=>setMessage(""),2600)};window.addEventListener("toast",listener);return()=>window.removeEventListener("toast",listener)},[]);return <AnimatePresence>{message&&<motion.div className="toast" initial={{opacity:0,y:18}} animate={{opacity:1,y:0}} exit={{opacity:0,y:8}}><CheckCircle2 size={18}/>{message}</motion.div>}</AnimatePresence>}

