<script lang="ts">
  import { onMount, onDestroy } from 'svelte';

  let canvas: HTMLCanvasElement;
  let trailsCanvas: HTMLCanvasElement;
  let ctx: CanvasRenderingContext2D | null = null;
  let trailsCtx: CanvasRenderingContext2D | null = null;
  let animationFrameId: number | null = null;

  const GRAVITY = 0.9;
  const PI_2 = Math.PI * 2;
  const PI_HALF = Math.PI * 0.5;

  const COLOR = {
    Red: '#ff0043',
    Green: '#14fc56',
    Blue: '#1e7fff',
    Purple: '#e60aff',
    Gold: '#ffbf36',
    White: '#ffffff'
  };

  const COLOR_CODES = Object.values(COLOR);
  const INVISIBLE = '_INVISIBLE_';

  interface Star {
    x: number;
    y: number;
    prevX: number;
    prevY: number;
    speedX: number;
    speedY: number;
    color: string;
    life: number;
    fullLife: number;
    visible: boolean;
    heavy: boolean;
    sparkFreq: number;
    sparkSpeed: number;
    sparkLife: number;
    sparkLifeVariation: number;
    sparkColor: string;
    sparkTimer: number;
    spinAngle: number;
    spinSpeed: number;
    spinRadius: number;
    secondColor?: string;
    transitionTime: number;
    colorChanged: boolean;
    strobe: boolean;
    strobeFreq: number;
    updateFrame: number;
  }

  interface Spark {
    x: number;
    y: number;
    prevX: number;
    prevY: number;
    speedX: number;
    speedY: number;
    color: string;
    life: number;
  }

  interface Shell {
    shellSize: number;
    spreadSize: number;
    starLife: number;
    starLifeVariation: number;
    starDensity: number;
    color: string | string[];
    secondColor?: string;
    glitter: string;
    glitterColor: string;
    pistil: boolean;
    pistilColor?: string;
    streamers: boolean;
    comet?: Star;
    horsetail?: boolean;
  }

  const Star = {
    active: {} as Record<string, Star[]>,
    _pool: [] as Star[],
    airDrag: 0.98,
    airDragHeavy: 0.992,
    drawWidth: 1,

    _new(): Star {
      return {} as Star;
    },

    add(x: number, y: number, color: string, angle: number, speed: number, life: number, speedOffX = 0, speedOffY = 0): Star {
      const instance = this._pool.pop() || this._new();
      
      instance.visible = true;
      instance.heavy = false;
      instance.x = x;
      instance.y = y;
      instance.prevX = x;
      instance.prevY = y;
      instance.color = color;
      instance.speedX = Math.sin(angle) * speed + speedOffX;
      instance.speedY = Math.cos(angle) * speed + speedOffY;
      instance.life = life;
      instance.fullLife = life;
      instance.spinAngle = Math.random() * PI_2;
      instance.spinSpeed = 0.8;
      instance.spinRadius = 0;
      instance.sparkFreq = 0;
      instance.sparkSpeed = 1;
      instance.sparkTimer = 0;
      instance.sparkColor = color;
      instance.sparkLife = 750;
      instance.sparkLifeVariation = 0.25;
      instance.strobe = false;
      instance.transitionTime = 0;
      instance.colorChanged = false;
      instance.updateFrame = 0;

      if (!this.active[color]) {
        this.active[color] = [];
      }
      this.active[color].push(instance);
      return instance;
    },

    returnInstance(instance: Star): void {
      if (instance.secondColor === INVISIBLE) {
        instance.sparkFreq = 0;
      }
      this._pool.push(instance);
    }
  };

  const Spark = {
    active: {} as Record<string, Spark[]>,
    _pool: [] as Spark[],
    airDrag: 0.9,
    drawWidth: 0.75,

    _new(): Spark {
      return {} as Spark;
    },

    add(x: number, y: number, color: string, angle: number, speed: number, life: number): void {
      const instance = this._pool.pop() || this._new();
      
      instance.x = x;
      instance.y = y;
      instance.prevX = x;
      instance.prevY = y;
      instance.color = color;
      instance.speedX = Math.sin(angle) * speed;
      instance.speedY = Math.cos(angle) * speed;
      instance.life = life;

      if (!this.active[color]) {
        this.active[color] = [];
      }
      this.active[color].push(instance);
    },

    returnInstance(instance: Spark): void {
      this._pool.push(instance);
    }
  };

  const BurstFlash = {
    active: [] as Array<{ x: number; y: number; radius: number }>,
    _pool: [] as Array<{ x: number; y: number; radius: number }>,

    add(x: number, y: number, radius: number): void {
      const instance = this._pool.pop() || { x: 0, y: 0, radius: 0 };
      instance.x = x;
      instance.y = y;
      instance.radius = radius;
      this.active.push(instance);
    },

    returnInstance(instance: { x: number; y: number; radius: number }): void {
      this._pool.push(instance);
    }
  };

  function random(min: number, max: number): number {
    return Math.random() * (max - min) + min;
  }

  function randomColor(): string {
    return COLOR_CODES[Math.floor(Math.random() * COLOR_CODES.length)];
  }

  function whiteOrGold(): string {
    return Math.random() < 0.5 ? COLOR.Gold : COLOR.White;
  }

  function makePistilColor(shellColor: string): string {
    return (shellColor === COLOR.White || shellColor === COLOR.Gold) 
      ? randomColor() 
      : whiteOrGold();
  }

  function crysanthemumShell(size = 3): Shell {
    const glitter = Math.random() < 0.25;
    const singleColor = Math.random() < 0.72;
    const color = singleColor ? randomColor() : [randomColor(), randomColor()];
    const pistil = singleColor && Math.random() < 0.42;
    const pistilColor = pistil && makePistilColor(typeof color === 'string' ? color : color[0]);
    const secondColor = singleColor && (Math.random() < 0.2 || color === COLOR.White) 
      ? pistilColor || randomColor() 
      : undefined;
    const streamers = !pistil && color !== COLOR.White && Math.random() < 0.42;
    let starDensity = glitter ? 1.1 : 1.25;

    return {
      shellSize: size,
      spreadSize: 300 + size * 100,
      starLife: 900 + size * 200,
      starLifeVariation: 0.125,
      starDensity,
      color: typeof color === 'string' ? color : color,
      secondColor,
      glitter: glitter ? 'light' : '',
      glitterColor: whiteOrGold(),
      pistil: !!pistil,
      pistilColor,
      streamers
    };
  }

  function crackleShell(size = 3): Shell {
    const color = Math.random() < 0.75 ? COLOR.Gold : randomColor();
    return {
      shellSize: size,
      spreadSize: 380 + size * 75,
      starDensity: 1,
      starLife: 600 + size * 100,
      starLifeVariation: 0.32,
      glitter: 'light',
      glitterColor: COLOR.Gold,
      color,
      pistil: Math.random() < 0.65,
      pistilColor: makePistilColor(color),
      streamers: false
    };
  }

  function crossetteShell(size = 3): Shell {
    const color = randomColor();
    return {
      shellSize: size,
      spreadSize: 300 + size * 100,
      starLife: 750 + size * 160,
      starLifeVariation: 0.4,
      starDensity: 0.85,
      color,
      crossette: true,
      pistil: Math.random() < 0.5,
      pistilColor: makePistilColor(color),
      streamers: false,
      glitter: ''
    };
  }

  function ghostShell(size = 3): Shell {
    const shell = crysanthemumShell(size);
    shell.starLife *= 1.5;
    let ghostColor = randomColor();
    while (ghostColor === COLOR.White) {
      ghostColor = randomColor();
    }
    shell.streamers = true;
    const pistil = Math.random() < 0.42;
    const pistilColor = pistil && makePistilColor(ghostColor);
    shell.color = INVISIBLE;
    shell.secondColor = ghostColor;
    shell.glitter = '';
    if (pistil) {
      shell.pistil = true;
      shell.pistilColor = pistilColor;
    }
    return shell;
  }

  function strobeShell(size = 3): Shell {
    const color = randomColor();
    return {
      shellSize: size,
      spreadSize: 280 + size * 92,
      starLife: 1100 + size * 200,
      starLifeVariation: 0.40,
      starDensity: 1.1,
      color,
      glitter: 'light',
      glitterColor: COLOR.White,
      strobe: true,
      strobeColor: Math.random() < 0.5 ? COLOR.White : undefined,
      pistil: Math.random() < 0.5,
      pistilColor: makePistilColor(color),
      streamers: false
    };
  }

  function palmShell(size = 3): Shell {
    const color = randomColor();
    const thick = Math.random() < 0.5;
    return {
      shellSize: size,
      color,
      spreadSize: 250 + size * 75,
      starDensity: thick ? 0.15 : 0.4,
      starLife: 1800 + size * 200,
      glitter: thick ? 'thick' : 'heavy',
      pistil: false,
      streamers: false
    };
  }

  function ringShell(size = 3): Shell {
    const color = randomColor();
    const pistil = Math.random() < 0.75;
    return {
      shellSize: size,
      ring: true,
      color,
      spreadSize: 300 + size * 100,
      starLife: 900 + size * 200,
      starCount: 2.2 * PI_2 * (size + 1),
      pistil,
      pistilColor: makePistilColor(color),
      glitter: !pistil ? 'light' : '',
      glitterColor: color === COLOR.Gold ? COLOR.Gold : COLOR.White,
      streamers: Math.random() < 0.3
    };
  }

  function floralShell(size = 3): Shell {
    return {
      shellSize: size,
      spreadSize: 300 + size * 120,
      starDensity: 0.12,
      starLife: 500 + size * 50,
      starLifeVariation: 0.5,
      color: Math.random() < 0.65 ? 'random' : (Math.random() < 0.15 ? randomColor() : [randomColor(), randomColor()]),
      floral: true,
      pistil: false,
      streamers: false,
      glitter: ''
    };
  }

  function fallingLeavesShell(size = 3): Shell {
    return {
      shellSize: size,
      color: INVISIBLE,
      spreadSize: 300 + size * 120,
      starDensity: 0.12,
      starLife: 500 + size * 50,
      starLifeVariation: 0.5,
      glitter: 'medium',
      glitterColor: COLOR.Gold,
      fallingLeaves: true,
      pistil: false,
      streamers: false
    };
  }

  function willowShell(size = 3): Shell {
    return {
      shellSize: size,
      spreadSize: 300 + size * 100,
      starDensity: 0.6,
      starLife: 3000 + size * 300,
      glitter: 'willow',
      glitterColor: COLOR.Gold,
      color: INVISIBLE,
      pistil: false,
      streamers: false
    };
  }

  function horsetailShell(size = 3): Shell {
    const color = randomColor();
    return {
      shellSize: size,
      horsetail: true,
      color,
      spreadSize: 250 + size * 38,
      starDensity: 0.9,
      starLife: 2500 + size * 300,
      glitter: 'medium',
      glitterColor: Math.random() < 0.5 ? whiteOrGold() : color,
      strobe: color === COLOR.White,
      pistil: false,
      streamers: false
    };
  }

  function randomShellName(): string {
    return Math.random() < 0.5 ? 'Crysanthemum' : [
      'Crackle', 'Crossette', 'Crysanthemum', 'Falling Leaves', 'Floral',
      'Ghost', 'Horse Tail', 'Palm', 'Ring', 'Strobe', 'Willow'
    ][Math.floor(Math.random() * 11) + 1];
  }

  function randomShell(size = 3): Shell {
    const shellName = randomShellName();
    switch (shellName) {
      case 'Crackle': return crackleShell(size);
      case 'Crossette': return crossetteShell(size);
      case 'Crysanthemum': return crysanthemumShell(size);
      case 'Falling Leaves': return fallingLeavesShell(size);
      case 'Floral': return floralShell(size);
      case 'Ghost': return ghostShell(size);
      case 'Horse Tail': return horsetailShell(size);
      case 'Palm': return palmShell(size);
      case 'Ring': return ringShell(size);
      case 'Strobe': return strobeShell(size);
      case 'Willow': return willowShell(size);
      default: return crysanthemumShell(size);
    }
  }

  function randomFinaleShell(size = 3): Shell {
    // Finale mode: 70% chance for cool shells (Crossette, Crackle, Floral, Falling Leaves)
    // 30% chance for other shells
    const rand = Math.random();
    if (rand < 0.7) {
      // Cool shells
      const coolShells = ['Crossette', 'Crackle', 'Floral', 'Falling Leaves'];
      const shellName = coolShells[Math.floor(Math.random() * coolShells.length)];
      switch (shellName) {
        case 'Crackle': return crackleShell(size);
        case 'Crossette': return crossetteShell(size);
        case 'Falling Leaves': return fallingLeavesShell(size);
        case 'Floral': return floralShell(size);
        default: return crossetteShell(size);
      }
    } else {
      // Other shells
      const otherShells = ['Crysanthemum', 'Ghost', 'Horse Tail', 'Palm', 'Ring', 'Strobe', 'Willow'];
      const shellName = otherShells[Math.floor(Math.random() * otherShells.length)];
      switch (shellName) {
        case 'Crysanthemum': return crysanthemumShell(size);
        case 'Ghost': return ghostShell(size);
        case 'Horse Tail': return horsetailShell(size);
        case 'Palm': return palmShell(size);
        case 'Ring': return ringShell(size);
        case 'Strobe': return strobeShell(size);
        case 'Willow': return willowShell(size);
        default: return crysanthemumShell(size);
      }
    }
  }

  function randomNormalShell(size = 3): Shell {
    // Normal mode: exclude shells with subsequent bursts (Crossette, Crackle, Floral, Falling Leaves)
    const normalShells = ['Crysanthemum', 'Ghost', 'Horse Tail', 'Palm', 'Ring', 'Strobe', 'Willow'];
    const shellName = normalShells[Math.floor(Math.random() * normalShells.length)];
    switch (shellName) {
      case 'Crysanthemum': return crysanthemumShell(size);
      case 'Ghost': return ghostShell(size);
      case 'Horse Tail': return horsetailShell(size);
      case 'Palm': return palmShell(size);
      case 'Ring': return ringShell(size);
      case 'Strobe': return strobeShell(size);
      case 'Willow': return willowShell(size);
      default: return crysanthemumShell(size);
    }
  }

  function createBurst(count: number, particleFactory: (angle: number, speedMult: number) => void, startAngle = 0, arcLength = PI_2): void {
    const R = 0.5 * Math.sqrt(count / Math.PI);
    const C = 2 * R * Math.PI;
    const C_HALF = C / 2;

    for (let i = 0; i <= C_HALF; i++) {
      const ringAngle = i / C_HALF * PI_HALF;
      const ringSize = Math.cos(ringAngle);
      const partsPerFullRing = C * ringSize;
      const partsPerArc = partsPerFullRing * (arcLength / PI_2);
      const angleInc = PI_2 / partsPerFullRing;
      const angleOffset = Math.random() * angleInc + startAngle;
      const maxRandomAngleOffset = angleInc * 0.33;

      for (let j = 0; j < partsPerArc; j++) {
        const randomAngleOffset = Math.random() * maxRandomAngleOffset;
        let angle = angleInc * j + angleOffset + randomAngleOffset;
        particleFactory(angle, ringSize);
      }
    }
  }

  // Special effects
  function crossetteEffect(star: Star): void {
    const startAngle = Math.random() * PI_HALF;
    for (let i = 0; i < 4; i++) {
      const angle = startAngle + (PI_2 * i) / 4;
      Star.add(star.x, star.y, star.color, angle, Math.random() * 0.6 + 0.75, 600);
    }
  }

  function floralEffect(star: Star): void {
    const count = 12;
    createBurst(count, (angle, speedMult) => {
      Star.add(star.x, star.y, star.color, angle, speedMult * 2.4, 1000 + Math.random() * 300, star.speedX, star.speedY);
    });
  }

  function fallingLeavesEffect(star: Star): void {
    createBurst(7, (angle, speedMult) => {
      const newStar = Star.add(star.x, star.y, INVISIBLE, angle, speedMult * 2.4, 2400 + Math.random() * 600, star.speedX, star.speedY);
      newStar.sparkColor = COLOR.Gold;
      newStar.sparkFreq = 144;
      newStar.sparkSpeed = 0.28;
      newStar.sparkLife = 750;
      newStar.sparkLifeVariation = 3.2;
    });
  }

  function crackleEffect(star: Star): void {
    const count = 32;
    for (let i = 0; i < count; i++) {
      const angle = (PI_2 * i) / count;
      Spark.add(star.x, star.y, COLOR.Gold, angle, Math.pow(Math.random(), 0.45) * 2.4, 300 + Math.random() * 200);
    }
  }

  class Shell {
    shellSize: number;
    spreadSize: number;
    starLife: number;
    starLifeVariation: number;
    starDensity: number;
    color: string | string[];
    secondColor?: string;
    glitter: string;
    glitterColor: string;
    pistil: boolean;
    pistilColor?: string;
    streamers: boolean;
    horsetail?: boolean;
    crossette?: boolean;
    crackle?: boolean;
    floral?: boolean;
    fallingLeaves?: boolean;
    ring?: boolean;
    strobe?: boolean;
    strobeColor?: string;
    comet?: Star;
    starCount?: number;

    constructor(options: Shell) {
      Object.assign(this, options);
      this.starLifeVariation = options.starLifeVariation || 0.125;
      this.color = options.color || randomColor();
      this.glitterColor = options.glitterColor || (typeof this.color === 'string' ? this.color : COLOR.White);

      if (!this.starCount) {
        const density = options.starDensity || 1;
        const scaledSize = this.spreadSize / 54;
        this.starCount = Math.max(6, scaledSize * scaledSize * density);
      }
    }

    launch(position: number, launchHeight: number): void {
      if (!canvas) return;
      
      const width = canvas.width;
      const height = canvas.height;
      // Smaller horizontal padding to allow wider launch area
      const hpad = 20;
      const vpad = 50;
      const minHeightPercent = 0.45;
      const minHeight = height - height * minHeightPercent;

      const launchX = position * (width - hpad * 2) + hpad;
      const launchY = height;
      const burstY = minHeight - (launchHeight * (minHeight - vpad));
      const launchDistance = launchY - burstY;
      const launchVelocity = Math.pow(launchDistance * 0.04, 0.64);

      const comet = this.comet = Star.add(
        launchX,
        launchY,
        typeof this.color === 'string' && this.color !== 'random' ? this.color : COLOR.White,
        Math.PI,
        launchVelocity * (this.horsetail ? 1.2 : 1),
        launchVelocity * (this.horsetail ? 100 : 400)
      );

      comet.heavy = true;
      comet.spinRadius = random(0.32, 0.85);
      comet.sparkFreq = 32;
      comet.sparkLife = 320;
      comet.sparkLifeVariation = 3;

      if (this.color === INVISIBLE) {
        comet.sparkColor = COLOR.Gold;
      }

      if (Math.random() > 0.4 && !this.horsetail) {
        comet.secondColor = INVISIBLE;
        comet.transitionTime = Math.pow(Math.random(), 1.5) * 700 + 500;
      }

      // Store burst position for later
      (this as any).burstX = launchX;
      (this as any).burstY = burstY;
      (this as any).launchVelocity = launchVelocity;
    }

    burst(x: number, y: number): void {
      const speed = this.spreadSize / 96;
      let color: string | null = null;
      let sparkFreq = 0;
      let sparkSpeed = 0;
      let sparkLife = 0;
      let sparkLifeVariation = 0.25;
      let onDeath: ((star: Star) => void) | null = null;

      if (this.crossette) {
        onDeath = crossetteEffect;
      }
      if (this.crackle) {
        onDeath = (star) => {
          crackleEffect(star);
        };
      }
      if (this.floral) {
        onDeath = floralEffect;
      }
      if (this.fallingLeaves) {
        onDeath = fallingLeavesEffect;
      }

      if (this.glitter === 'light') {
        sparkFreq = 400;
        sparkSpeed = 0.3;
        sparkLife = 300;
        sparkLifeVariation = 2;
      } else if (this.glitter === 'medium') {
        sparkFreq = 200;
        sparkSpeed = 0.44;
        sparkLife = 700;
        sparkLifeVariation = 2;
      } else if (this.glitter === 'heavy') {
        sparkFreq = 80;
        sparkSpeed = 0.8;
        sparkLife = 1400;
        sparkLifeVariation = 2;
      } else if (this.glitter === 'thick') {
        sparkFreq = 16;
        sparkSpeed = 1.65;
        sparkLife = 1400;
        sparkLifeVariation = 3;
      } else if (this.glitter === 'streamer') {
        sparkFreq = 32;
        sparkSpeed = 1.05;
        sparkLife = 620;
        sparkLifeVariation = 2;
      } else if (this.glitter === 'willow') {
        sparkFreq = 120;
        sparkSpeed = 0.34;
        sparkLife = 1400;
        sparkLifeVariation = 3.8;
      }

      const starFactory = (angle: number, speedMult: number) => {
        const standardInitialSpeed = this.spreadSize / 1800;
        const star = Star.add(
          x,
          y,
          color || randomColor(),
          angle,
          speedMult * speed,
          this.starLife + Math.random() * this.starLife * this.starLifeVariation,
          this.horsetail ? (this.comet?.speedX || 0) : 0,
          this.horsetail ? (this.comet?.speedY || 0) : -standardInitialSpeed
        );

        if (onDeath) {
          (star as any).onDeath = onDeath;
        }

        if (this.secondColor) {
          star.transitionTime = this.starLife * (Math.random() * 0.05 + 0.32);
          star.secondColor = this.secondColor;
        }

        if (this.strobe) {
          star.transitionTime = this.starLife * (Math.random() * 0.08 + 0.46);
          star.strobe = true;
          star.strobeFreq = Math.random() * 20 + 40;
          if (this.strobeColor) {
            star.secondColor = this.strobeColor;
          }
        }

        if (this.glitter) {
          star.sparkFreq = sparkFreq;
          star.sparkSpeed = sparkSpeed;
          star.sparkLife = sparkLife;
          star.sparkLifeVariation = sparkLifeVariation;
          star.sparkColor = this.glitterColor;
          star.sparkTimer = Math.random() * star.sparkFreq;
        }
      };

      if (this.ring) {
        const ringStartAngle = Math.random() * Math.PI;
        const ringSquash = Math.pow(Math.random(), 2) * 0.85 + 0.15;
        const starCount = this.starCount || 80;
        
        for (let i = 0; i < starCount; i++) {
          const angle = (PI_2 * i) / starCount;
          const initSpeedX = Math.sin(angle) * speed * ringSquash;
          const initSpeedY = Math.cos(angle) * speed;
          const newSpeed = Math.sqrt(initSpeedX * initSpeedX + initSpeedY * initSpeedY);
          const newAngle = Math.atan2(initSpeedX, initSpeedY) + ringStartAngle;
          
          const star = Star.add(
            x,
            y,
            typeof this.color === 'string' ? this.color : randomColor(),
            newAngle,
            newSpeed,
            this.starLife + Math.random() * this.starLife * this.starLifeVariation
          );
          
          if (this.glitter) {
            star.sparkFreq = sparkFreq;
            star.sparkSpeed = sparkSpeed;
            star.sparkLife = sparkLife;
            star.sparkLifeVariation = sparkLifeVariation;
            star.sparkColor = this.glitterColor;
            star.sparkTimer = Math.random() * star.sparkFreq;
          }
        }
      } else if (typeof this.color === 'string') {
        if (this.color === 'random') {
          color = null;
        } else {
          color = this.color;
        }
        createBurst(this.starCount || 80, starFactory);
      } else if (Array.isArray(this.color)) {
        if (Math.random() < 0.5) {
          const start = Math.random() * Math.PI;
          const start2 = start + Math.PI;
          color = this.color[0];
          createBurst((this.starCount || 80) / 2, starFactory, start, Math.PI);
          color = this.color[1];
          createBurst((this.starCount || 80) / 2, starFactory, start2, Math.PI);
        } else {
          color = this.color[0];
          createBurst((this.starCount || 80) / 2, starFactory);
          color = this.color[1];
          createBurst((this.starCount || 80) / 2, starFactory);
        }
      }

      if (this.pistil) {
        const innerShell = new Shell({
          shellSize: this.shellSize,
          spreadSize: this.spreadSize * 0.5,
          starLife: this.starLife * 0.6,
          starLifeVariation: this.starLifeVariation,
          starDensity: 1.4,
          color: this.pistilColor || COLOR.White,
          glitter: 'light',
          glitterColor: this.pistilColor === COLOR.Gold ? COLOR.Gold : COLOR.White,
          pistil: false,
          streamers: false
        });
        innerShell.burst(x, y);
      }

      if (this.streamers) {
        const innerShell = new Shell({
          shellSize: this.shellSize,
          spreadSize: this.spreadSize * 0.9,
          starLife: this.starLife * 0.8,
          starLifeVariation: this.starLifeVariation,
          starCount: Math.floor(Math.max(6, this.spreadSize / 45)),
          color: COLOR.White,
          glitter: 'streamer',
          pistil: false,
          streamers: false
        });
        innerShell.burst(x, y);
      }

      // BurstFlash.add(x, y, this.spreadSize / 4); // Disabled - no orange flash
    }
  }

  let currentFrame = 0;
  let autoLaunchTime = 0;
  let elapsedTime = 0;
  const shells: Shell[] = [];
  
  function isFireworksSeason(): boolean {
    const now = new Date();
    const month = now.getMonth(); // 0-11 (0 = January)
    const date = now.getDate();
    
    // December 25
    if (month === 11 && date === 25) return true;
    
    // December 31 - January 30
    if (month === 11 && date >= 31) return true; // December 31
    if (month === 0 && date <= 30) return true; // January 1-30
    
    return false;
  }
  
  // Finale timing: wait 10 minutes (with 1-5 min offset), then active for 15-60 seconds
  const FINALE_INITIAL_DELAY = 600000; // 10 minutes base in ms
  const FINALE_INITIAL_OFFSET = 60000; // 1 minute min offset
  const FINALE_OFFSET_RANGE = 240000; // 4 minutes range (1-5 min total offset)
  const FINALE_DURATION_MIN = 15000; // 15 seconds
  const FINALE_DURATION_MAX = 60000; // 60 seconds
  const FINALE_INTERVAL = 600000; // 10 minutes between finales
  let firstFinaleTime = FINALE_INITIAL_DELAY + FINALE_INITIAL_OFFSET + Math.random() * FINALE_OFFSET_RANGE;
  let finaleStartTime = -1;
  let finaleDuration = FINALE_DURATION_MIN + Math.random() * (FINALE_DURATION_MAX - FINALE_DURATION_MIN);

  function fitShellPositionInBoundsH(position: number): number {
    // Allow wider launch area - smaller edge margin
    const edge = 0.05;
    return (1 - edge * 2) * position + edge;
  }

  function fitShellPositionInBoundsV(position: number): number {
    return position * 0.75;
  }

  function getRandomShellSize(isFinale: boolean): { size: number; x: number; height: number } {
    let baseSize = 4; // 8" shell
    let maxVariance = Math.min(2.5, baseSize);
    
    if (!isFinale) {
      // Normal mode: limit to smaller shells (max size ~1.5)
      baseSize = 1.5;
      maxVariance = 1.0;
    } else {
      // Finale mode: 1.5x the size
      baseSize = 4 * 1.5;
      maxVariance = Math.min(2.5 * 1.5, baseSize);
    }
    
    const variance = Math.random() * maxVariance;
    const size = baseSize - variance;
    const height = maxVariance === 0 ? Math.random() : 1 - (variance / maxVariance);
    // Allow shells to launch from anywhere across the width, not just center
    const x = Math.random();

    return {
      size,
      x: fitShellPositionInBoundsH(x),
      height: fitShellPositionInBoundsV(height)
    };
  }

  function isFinaleMode(): boolean {
    // Check if we should start the first finale
    if (elapsedTime >= firstFinaleTime && finaleStartTime < 0) {
      finaleStartTime = elapsedTime;
      finaleDuration = FINALE_DURATION_MIN + Math.random() * (FINALE_DURATION_MAX - FINALE_DURATION_MIN);
    }
    
    // Check if we're currently in a finale
    if (finaleStartTime >= 0 && elapsedTime < finaleStartTime + finaleDuration) {
      return true;
    }
    
    // If finale just ended, schedule the next one
    if (finaleStartTime >= 0 && elapsedTime >= finaleStartTime + finaleDuration) {
      finaleStartTime = -1;
      firstFinaleTime = elapsedTime + FINALE_INTERVAL;
      finaleDuration = FINALE_DURATION_MIN + Math.random() * (FINALE_DURATION_MAX - FINALE_DURATION_MIN);
    }
    
    return false;
  }

  function seqRandomShell(isFinale: boolean): number {
    const size = getRandomShellSize(isFinale);
    const shell = new Shell(isFinale ? randomFinaleShell(size.size) : randomNormalShell(size.size));
    
    // Finale mode: double the particle count
    if (isFinale) {
      shell.starCount = (shell.starCount || 0) * 2;
      shell.starDensity = (shell.starDensity || 1) * 2;
    }
    
    shell.launch(size.x, size.height);
    shells.push(shell);

    if (isFinale) {
      // Fast finale timing
      let extraDelay = shell.starLife * 0.3;
      return 300 + Math.random() * 200 + extraDelay;
    } else {
      // Normal slower timing - much less frequent
      let extraDelay = shell.starLife;
      return 2500 + Math.random() * 1500 + extraDelay;
    }
  }

  function update(frameTime = 16, lag = 1): void {
    if (!ctx || !trailsCtx || !canvas) return;
    
    // Only run fireworks during allowed dates
    if (!isFireworksSeason()) return;

    const width = canvas.width;
    const height = canvas.height;
    const timeStep = frameTime;
    const speed = lag;
    const starDrag = 1 - (1 - Star.airDrag) * speed;
    const starDragHeavy = 1 - (1 - Star.airDragHeavy) * speed;
    const sparkDrag = 1 - (1 - Spark.airDrag) * speed;
    const gAcc = (timeStep / 1000) * GRAVITY;

    currentFrame++;
    elapsedTime += timeStep;

    // Check if we're in finale mode
    const isFinale = isFinaleMode();

    // Auto launch shells
    autoLaunchTime -= timeStep;
    if (autoLaunchTime <= 0) {
      const delay = seqRandomShell(isFinale);
      autoLaunchTime = delay * (isFinale ? 0.5 : 1.25);
    }

    // Update shells (comets)
    for (let i = shells.length - 1; i >= 0; i--) {
      const shell = shells[i];
      if (!shell.comet) continue;

      const comet = shell.comet;
      if (comet.updateFrame === currentFrame) continue;
      comet.updateFrame = currentFrame;

      comet.life -= timeStep;
      if (comet.life <= 0) {
        shell.burst((shell as any).burstX || comet.x, (shell as any).burstY || comet.y);
        shells.splice(i, 1);
        Star.returnInstance(comet);
      } else {
        const burnRate = Math.pow(comet.life / comet.fullLife, 0.5);
        const burnRateInverse = 1 - burnRate;

        comet.prevX = comet.x;
        comet.prevY = comet.y;
        comet.x += comet.speedX * speed;
        comet.y += comet.speedY * speed;

        if (!comet.heavy) {
          comet.speedX *= starDrag;
          comet.speedY *= starDrag;
        } else {
          comet.speedX *= starDragHeavy;
          comet.speedY *= starDragHeavy;
        }
        comet.speedY += gAcc;

        if (comet.spinRadius) {
          comet.spinAngle += comet.spinSpeed * speed;
          comet.x += Math.sin(comet.spinAngle) * comet.spinRadius * speed;
          comet.y += Math.cos(comet.spinAngle) * comet.spinRadius * speed;
        }

        if (comet.sparkFreq) {
          comet.sparkTimer -= timeStep;
          while (comet.sparkTimer < 0) {
            comet.sparkTimer += comet.sparkFreq * 0.75 + comet.sparkFreq * burnRateInverse * 4;
            Spark.add(
              comet.x,
              comet.y,
              comet.sparkColor,
              Math.random() * PI_2,
              Math.random() * comet.sparkSpeed * burnRate,
              comet.sparkLife * 0.8 + Math.random() * comet.sparkLifeVariation * comet.sparkLife
            );
          }
        }

        if (comet.life < comet.transitionTime) {
          if (comet.secondColor && !comet.colorChanged) {
            comet.colorChanged = true;
            const oldColor = comet.color;
            comet.color = comet.secondColor;
            const oldArray = Star.active[oldColor];
            const index = oldArray.indexOf(comet);
            if (index > -1) {
              oldArray.splice(index, 1);
            }
            if (!Star.active[comet.secondColor]) {
              Star.active[comet.secondColor] = [];
            }
            Star.active[comet.secondColor].push(comet);
            if (comet.secondColor === INVISIBLE) {
              comet.sparkFreq = 0;
            }
          }
        }
      }
    }

    // Update stars
    COLOR_CODES.forEach(color => {
      const stars = Star.active[color] || [];
      for (let i = stars.length - 1; i >= 0; i--) {
        const star = stars[i];
        if (star.updateFrame === currentFrame) continue;
        star.updateFrame = currentFrame;

        star.life -= timeStep;
        if (star.life <= 0) {
          stars.splice(i, 1);
          if ((star as any).onDeath) {
            (star as any).onDeath(star);
          }
          Star.returnInstance(star);
        } else {
          const burnRate = Math.pow(star.life / star.fullLife, 0.5);
          const burnRateInverse = 1 - burnRate;

          star.prevX = star.x;
          star.prevY = star.y;
          star.x += star.speedX * speed;
          star.y += star.speedY * speed;

          if (!star.heavy) {
            star.speedX *= starDrag;
            star.speedY *= starDrag;
          } else {
            star.speedX *= starDragHeavy;
            star.speedY *= starDragHeavy;
          }
          star.speedY += gAcc;

          if (star.spinRadius) {
            star.spinAngle += star.spinSpeed * speed;
            star.x += Math.sin(star.spinAngle) * star.spinRadius * speed;
            star.y += Math.cos(star.spinAngle) * star.spinRadius * speed;
          }

          if (star.sparkFreq) {
            star.sparkTimer -= timeStep;
            while (star.sparkTimer < 0) {
              star.sparkTimer += star.sparkFreq * 0.75 + star.sparkFreq * burnRateInverse * 4;
              Spark.add(
                star.x,
                star.y,
                star.sparkColor,
                Math.random() * PI_2,
                Math.random() * star.sparkSpeed * burnRate,
                star.sparkLife * 0.8 + Math.random() * star.sparkLifeVariation * star.sparkLife
              );
            }
          }

          if (star.life < star.transitionTime) {
            if (star.secondColor && !star.colorChanged) {
              star.colorChanged = true;
              const oldColor = star.color;
              star.color = star.secondColor;
              const oldArray = Star.active[oldColor];
              const index = oldArray.indexOf(star);
              if (index > -1) {
                oldArray.splice(index, 1);
              }
              if (!Star.active[star.secondColor]) {
                Star.active[star.secondColor] = [];
              }
              Star.active[star.secondColor].push(star);
              if (star.secondColor === INVISIBLE) {
                star.sparkFreq = 0;
              }
            }

            if (star.strobe) {
              star.visible = Math.floor(star.life / star.strobeFreq) % 3 === 0;
            }
          }
        }
      }

      // Update sparks
      const sparks = Spark.active[color] || [];
      for (let i = sparks.length - 1; i >= 0; i--) {
        const spark = sparks[i];
        spark.life -= timeStep;
        if (spark.life <= 0) {
          sparks.splice(i, 1);
          Spark.returnInstance(spark);
        } else {
          spark.prevX = spark.x;
          spark.prevY = spark.y;
          spark.x += spark.speedX * speed;
          spark.y += spark.speedY * speed;
          spark.speedX *= sparkDrag;
          spark.speedY *= sparkDrag;
          spark.speedY += gAcc;
        }
      }
    });

    render(speed);
  }

  function render(speed: number): void {
    if (!ctx || !trailsCtx || !canvas) return;

    const width = canvas.width;
    const height = canvas.height;

    // Clear trails canvas completely (no fade/long exposure)
    trailsCtx.globalCompositeOperation = 'source-over';
    trailsCtx.clearRect(0, 0, width, height);

    // Main canvas clear
    ctx.clearRect(0, 0, width, height);

    // Burst flashes disabled - no orange circles

    trailsCtx.globalCompositeOperation = 'lighten';

    // Draw stars
    trailsCtx.lineWidth = Star.drawWidth;
    trailsCtx.lineCap = 'round';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1;
    ctx.beginPath();

    COLOR_CODES.forEach(color => {
      const stars = Star.active[color] || [];
      trailsCtx.strokeStyle = color;
      trailsCtx.beginPath();

      stars.forEach(star => {
        if (star.visible) {
          trailsCtx.moveTo(star.x, star.y);
          trailsCtx.lineTo(star.prevX, star.prevY);
          ctx.moveTo(star.x, star.y);
          ctx.lineTo(star.x - star.speedX * 1.6, star.y - star.speedY * 1.6);
        }
      });

      trailsCtx.stroke();
    });

    ctx.stroke();

    // Draw sparks
    trailsCtx.lineWidth = Spark.drawWidth;
    trailsCtx.lineCap = 'butt';

    COLOR_CODES.forEach(color => {
      const sparks = Spark.active[color] || [];
      trailsCtx.strokeStyle = color;
      trailsCtx.beginPath();

      sparks.forEach(spark => {
        trailsCtx.moveTo(spark.x, spark.y);
        trailsCtx.lineTo(spark.prevX, spark.prevY);
      });

      trailsCtx.stroke();
    });
  }

  function resize(): void {
    if (!canvas || !trailsCanvas) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = w;
    canvas.height = h;
    trailsCanvas.width = w;
    trailsCanvas.height = h;
  }

  function tick(): void {
    const now = performance.now();
    const frameTime = 16;
    const lag = 1;
    update(frameTime, lag);
    animationFrameId = requestAnimationFrame(tick);
  }

  onMount(() => {
    if (!canvas || !trailsCanvas) return;
    
    // Only initialize if it's fireworks season
    if (!isFireworksSeason()) return;

    ctx = canvas.getContext('2d');
    trailsCtx = trailsCanvas.getContext('2d');
    if (!ctx || !trailsCtx) return;

    // Initialize star/spark collections
    COLOR_CODES.forEach(color => {
      Star.active[color] = [];
      Spark.active[color] = [];
    });

    resize();
    window.addEventListener('resize', resize);

    // Start first shell
    setTimeout(() => {
      seqRandomShell(isFinaleMode());
    }, 500);

    tick();
  });

  onDestroy(() => {
    if (animationFrameId) {
      cancelAnimationFrame(animationFrameId);
    }
    window.removeEventListener('resize', resize);
  });
</script>

{#if isFireworksSeason()}
<div class="canvas-container">
  <canvas bind:this={trailsCanvas} class="trails-canvas"></canvas>
  <canvas bind:this={canvas} class="main-canvas"></canvas>
</div>
{/if}

<style>
  .canvas-container {
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    z-index: 9999;
  }

  .trails-canvas,
  .main-canvas {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    mix-blend-mode: lighten;
    transform: translateZ(0);
  }
</style>