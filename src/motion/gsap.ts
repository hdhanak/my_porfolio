import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(ScrollTrigger, SplitText, useGSAP);
gsap.defaults({ ease: "power3.out" });

export { gsap, ScrollTrigger, SplitText, useGSAP };

if (import.meta.env.DEV) (window as unknown as { __gsap: typeof gsap; __ST: typeof ScrollTrigger }).__gsap = gsap, (window as unknown as { __ST: typeof ScrollTrigger }).__ST = ScrollTrigger;
