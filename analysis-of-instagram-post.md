**Detailed Technical & Visual Description of the Reference Reel**  
*(For Claude – Prototype Scope)*

This is a high-end, scroll-driven cinematic 3D website for a construction company called **VIGA**. The entire experience is one continuous Three.js scene controlled by scroll progress. It is not a traditional multi-page website with separate sections — it is a long, immersive 3D storytelling journey.

### Overall Style & Atmosphere
- Dark, industrial, cinematic, premium construction aesthetic.
- Realistic 3D models with good lighting, shadows, and materials (steel, concrete, metal, rubber).
- Smooth, high-quality camera work tied tightly to scroll.
- Minimal UI. Most information is revealed through the 3D experience itself.
- High production value (Awwwards / FWA level).

### Exact Sequence of Interactions (in order of appearance)

**1. Logo + Crane Interaction (Hero opening)**
- Large bold logo text “VIGA” appears.
- The letter **“I”** is not flat text. It is a real 3D steel I-beam.
- A detailed 3D construction crane is positioned above/beside the logo.
- As the user starts scrolling, the crane’s hook and cable lower, attach to the steel beam “I”, and lift it upward out of the logo, separating it from the rest of the letters.
- Cable length is driven by scroll progress using linear interpolation (`lerp`).
- The hanging beam has a subtle natural swing:  
  `rotation.z = Math.sin(time * 2) * 0.03`

**2. Split-Screen Truck Sequence**
- The screen is split horizontally.
- **Top half**: Fully 3D construction truck (dump truck or similar heavy vehicle). The truck is detailed (wheels, body, lights, etc.).
- **Bottom half**: Website content / text / UI that moves horizontally.
- As the user scrolls, the truck “drives” forward while the bottom content tracks sideways, making the entire page feel like a road.
- Horizontal movement formula used:  
  `translateX = -scrollProgress * (trackWidth - window.innerWidth)`
- Truck wheels rotate correctly based on distance traveled:  
  `wheelRotation = distanceTraveled / wheelRadius`
- Camera is fixed relative to the truck or follows it smoothly.

**3. Shipping Container Portal Transition**
- Camera moves behind the truck.
- A large shipping container appears in front.
- The container doors open approximately 110 degrees.
- The camera flies directly into and through the dark interior of the container.
- While the camera is inside the dark container, the next section of the website is loaded/swapped in the background.
- When the camera exits the other side of the container, the new section is revealed seamlessly (classic “portal” transition technique).

**4. Construction Time-Lapse**
- A fixed camera angle looking at the same street / construction site.
- Multiple (at least 5) photographs of the exact same viewpoint taken at different construction stages.
- As the user scrolls, the images crossfade smoothly into each other, creating a time-lapse effect of the building being constructed.
- The transition is tied directly to scroll progress.

**5. Day Counter**
- A large numerical day counter is displayed (format like “DAY 001”, “DAY 127”, etc.).
- It advances with scroll progress using this exact formula:  
  `day = Math.round(1 + scrollProgress * 639)`  
  → ranges from Day 001 to Day 640.
- Specific construction phases are triggered at fixed day numbers (e.g., foundation → structure → exterior → finishing).

**6. Building Floor Picker (Interactive Tower)**
- A tall multi-story building / tower model is shown.
- 15 invisible horizontal hit zones (strips) are placed over the height of the building.
- When the user hovers over a strip:
  - That floor level glows / highlights.
  - A label appears (example: “Level 07”).
- Clicking a floor makes the camera smoothly move inside that floor level.

