# ⚡ DUALEDGE

**Fast-Paced Ability Arena Shooter**

A multiplayer arena shooter where every player chooses 2 abilities from a diverse pool to create their unique playstyle. Wall ride, double jump, grapple, dash - mix and match to dominate the arena!

![DUALEDGE Banner](https://via.placeholder.com/800x400/0a0a12/00f5ff?text=DUALEDGE)

## 🎮 Game Overview

### Core Concept
Every player has the same base mechanics (run, crouch, shoot), but selects **2 abilities** from a pool of 12+ options. This creates endless combinations and playstyles!

### Abilities Pool

| Movement | Combat | Utility |
|----------|--------|---------|
| 🧗 Wall Climb | 🪝 Grapple Hook | ⚡ Trap |
| ⬆️ Double Jump | 💨 Dash | 🤜 Grab |
| 🏃 Wall Ride | 💥 Ground Pound | 🛡️ Shield |
| 🛷 Slide Boost | 🚀 High Jump | 👻 Invisibility |

### Weapons
- 🔫 **Pistol** - Reliable sidearm (starter)
- 🔫 **Vector SMG** - High fire rate
- 🔫 **AR-15** - Balanced assault rifle
- 🔫 **Striker Shotgun** - Devastating close range
- 🎯 **Longshot Sniper** - One shot potential
- 🚀 **Havoc RPG** - Explosive chaos

### Progression System
- 💎 Earn **Credits** from matches
- 🛒 **Shop** to buy new abilities, weapons, skins
- 📦 **Loot Crates** for random rewards
- 🎨 **Skins** to customize your look

## 🚀 Quick Start

### Prerequisites
- Node.js 18+
- npm or yarn

### Installation

```bash
# Navigate to project
cd dualedge

# Install dependencies
npm install

# Start the server
npm start
```

Game available at `http://localhost:3000`

### Development Mode

```bash
npm run dev
```

## 🎮 Controls

### Desktop

| Action | Key |
|--------|-----|
| Move | W/A/S/D |
| Look | Mouse |
| Jump | Space |
| Crouch | C / Left Ctrl |
| Sprint | Left Shift |
| Ability 1 | Q |
| Ability 2 | E |
| Shoot | Left Click |
| Aim (ADS) | Right Click |
| Reload | R |
| Weapon Switch | 1-6 |
| Pause | Escape |

### Mobile
- Left joystick: Movement
- Right joystick: Camera/Aim
- Shoot button: Fire weapon
- Q/E buttons: Use abilities
- Jump button: Jump

## 📱 Mobile Builds

### Capacitor Setup

```bash
# Add platforms
npm run cap:add:ios
npm run cap:add:android

# Sync web assets
npm run cap:sync

# Open in IDE
npm run cap:open:ios      # Xcode
npm run cap:open:android  # Android Studio
```

## 🏗️ Project Structure

```
dualedge/
├── server/
│   ├── index.js          # Express + Socket.io server
│   └── GameRoom.js       # Game room logic
├── public/
│   ├── index.html        # Main HTML
│   ├── css/
│   │   └── style.css     # Cyberpunk styling
│   └── js/
│       ├── main.js       # Entry point
│       ├── Game.js       # Three.js game engine
│       ├── NetworkManager.js
│       └── UIManager.js
├── capacitor.config.json
├── package.json
└── README.md
```

## 🔧 Configuration

### Server Port
```javascript
// server/index.js
const PORT = process.env.PORT || 3000;
```

### Game Settings
```javascript
// server/GameRoom.js
this.roundTime = 180;     // Round duration (seconds)
this.maxPlayers = 8;      // Max players per room
```

## 🎨 Customization

### Theme Colors
```css
/* public/css/style.css */
:root {
    --cyan: #00f5ff;      /* Primary accent */
    --magenta: #ff00aa;   /* Secondary accent */
    --gold: #ffd93d;      /* Credits/rewards */
}
```

### Adding New Abilities
1. Add definition in `UIManager.js` → `getAbilityDefinitions()`
2. Implement logic in `Game.js` → `useAbility()` and `updateAbilities()`
3. Add cooldown and visual effects

## 🌐 Deployment

### Heroku
```bash
heroku create dualedge
git push heroku main
```

### Railway/Render
1. Connect GitHub repo
2. Set build: `npm install`
3. Set start: `npm start`

## 🐛 Troubleshooting

### Connection Issues
- Verify server is running
- Check firewall settings
- Mobile: same network as server

### Performance
- Lower renderer pixel ratio
- Reduce shadow quality
- Disable fog for better FPS

## 🤝 Contributing

1. Fork the repository
2. Create feature branch (`git checkout -b feature/awesome`)
3. Commit changes (`git commit -m 'Add awesome feature'`)
4. Push to branch (`git push origin feature/awesome`)
5. Open Pull Request

## 📄 License

MIT License - modify and distribute freely!

---

**Built with ⚡ using Three.js, Socket.io, and Capacitor**

*Choose your edge. Dominate the arena.*
