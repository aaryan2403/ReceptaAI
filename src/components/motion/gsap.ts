// Single place where GSAP and its plugins are registered for the marketing site.
// GSAP (incl. ScrollTrigger and SplitText) is free for commercial use under the
// Standard "No Charge" GSAP License: https://gsap.com/standard-license
// This module is only ever loaded with import() from useGsapEffect, so GSAP stays out of the
// first download and arrives after the page is already visible and interactive.
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { SplitText } from 'gsap/SplitText'

gsap.registerPlugin(ScrollTrigger, SplitText)

/** Shared easing so every motion on the site feels like one system. */
export const EASE = {
  out: 'power3.out',
  inOut: 'power2.inOut',
  expo: 'expo.out',
} as const

export { gsap, ScrollTrigger, SplitText }
