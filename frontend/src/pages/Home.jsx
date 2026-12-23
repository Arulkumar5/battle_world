import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Bot,
  Box,
  ClipboardCheck,
  Layers,
  Network,
  Play,
  RotateCw,
  Search,
  Sparkles,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import AnatomyCanvas from '../components/three/AnatomyCanvas';

const FEATURES = [
  {
    icon: Box,
    title: 'Interactive 3D Dissection',
    desc: 'Rotate, zoom, pan, and click individual bones, muscles, organs, nerves, and major vessels in real-time WebGL.',
  },
  {
    icon: Layers,
    title: 'Layer-by-Layer Exploration',
    desc: 'Peel away translucent skin, superficial muscles, and deep stabilizers to reveal the skeleton and internal viscera.',
  },
  {
    icon: Network,
    title: 'Six Major Body Systems',
    desc: 'Isolate Muscular, Skeletal, Nervous, Circulatory, Respiratory, and Digestive systems with focused camera framing.',
  },
  {
    icon: Bot,
    title: 'AI Anatomy Assistant',
    desc: 'Ask clinical and structural questions in a conversational study companion designed for future Gemini API integration.',
  },
  {
    icon: ClipboardCheck,
    title: 'Adaptive Anatomy Quizzes',
    desc: 'Reinforce retention with category-based identification quizzes, instant feedback explanations, and score analytics.',
  },
  {
    icon: Search,
    title: 'Instant Structure Search',
    desc: 'Find muscles, bones, organs, or nerves by name or region and jump directly into their highlighted 3D view.',
  },
];

const BENEFITS = [
  {
    num: '01',
    title: 'Spatial Understanding Beyond 2D Textbooks',
    desc: 'Flat illustrations hide overlapping relationships. Inspect how the diaphragm separates lungs from liver and how the heart rests in the cardiac notch from any angle.',
  },
  {
    num: '02',
    title: 'Built for Pre-Med, Nursing & Allied Health',
    desc: 'Every major muscle includes origin, insertion, action, and innervation alongside concise clinical notes designed for rapid exam recall.',
  },
  {
    num: '03',
    title: 'Real-Time Physiological Motion',
    desc: 'Subtle cardiac pulsation and thoracic breathing cycles bring the cardiovascular and respiratory systems to life inside the 3D scene.',
  },
  {
    num: '04',
    title: 'Modular GLB/GLTF & FastAPI Ready',
    desc: 'Starts immediately with a separately meshed procedural 3D human body and includes drop-in support for licensed GLB assets and a FastAPI + PostgreSQL backend.',
  },
];

const PREVIEW_MODES = [
  { id: 'all', label: 'Full Body' },
  { id: 'skeletal', label: 'Skeleton' },
  { id: 'muscular', label: 'Muscles' },
  { id: 'circulatory', label: 'Circulatory' },
  { id: 'nervous', label: 'Nervous' },
];

export default function Home() {
  const [previewSystem, setPreviewSystem] = useState('all');

  const previewLayers = {
    skin: { visible: previewSystem === 'all', opacity: 0.24 },
    'superficial-muscles': {
      visible: previewSystem === 'all' || previewSystem === 'muscular',
      opacity: previewSystem === 'all' ? 0.55 : 0.94,
    },
    'deep-muscles': {
      visible: previewSystem === 'all' || previewSystem === 'muscular',
      opacity: previewSystem === 'all' ? 0.65 : 0.94,
    },
    bones: { visible: true, opacity: previewSystem === 'skeletal' ? 1 : 0.85 },
    'internal-organs': { visible: true, opacity: 1 },
  };

  return (
    <div>
      <Navbar />

      {/* HERO SECTION */}
      <section className="hero-section">
        <div className="container">
          <div className="hero-grid">
            <div>
              <div className="hero-kicker">
                <span className="badge">
                  <Sparkles size={12} /> Interactive Medical Education SaaS
                </span>
              </div>

              <h1 className="hero-title">
                Discover the <span className="gradient-text">Human Body</span> in 3D
              </h1>

              <p className="hero-desc">
                Explore human anatomy through interactive 3D models, detailed anatomical information and immersive learning experiences.
              </p>

              <div className="hero-cta">
                <Link to="/viewer" className="btn btn-primary btn-lg">
                  <Box size={18} /> Explore 3D Anatomy
                </Link>
                <Link to="/study" className="btn btn-secondary btn-lg">
                  <Play size={17} /> Start Learning
                </Link>
              </div>

              <div className="hero-stats">
                <div className="hero-stat">
                  <div className="hero-stat-value">6</div>
                  <div className="hero-stat-label">Body Systems</div>
                </div>
                <div className="hero-stat">
                  <div className="hero-stat-value">35+</div>
                  <div className="hero-stat-label">3D Structures</div>
                </div>
                <div className="hero-stat">
                  <div className="hero-stat-value">5</div>
                  <div className="hero-stat-label">Dissection Layers</div>
                </div>
              </div>
            </div>

            {/* Professional 3D Anatomy Hero Preview */}
            <div className="hero-canvas-card" style={{ position: 'relative', overflow: 'hidden' }}>
              <div className="hero-canvas-top">
                <span className="badge" style={{ background: 'rgba(4,10,24,0.78)', backdropFilter: 'blur(8px)' }}>
                  <span className="pulse-dot" /> Interactive 3D Atlas
                </span>
                <Link
                  to="/viewer"
                  className="badge muted"
                  style={{ background: 'rgba(4,10,24,0.78)', backdropFilter: 'blur(8px)', textDecoration: 'none' }}
                >
                  <Box size={11} /> Launch WebGL
                </Link>
              </div>

              <img
                src="/images/hero-anatomy.jpg"
                alt="Interactive 3D Human Anatomy model showing muscular, skeletal, circulatory, respiratory, and nervous systems"
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  objectPosition: 'center top',
                  display: 'block',
                }}
              />

              <div className="hero-canvas-hud">
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {PREVIEW_MODES.map((m) => (
                    <Link
                      key={m.id}
                      to={m.id === 'all' ? '/viewer' : `/viewer?system=${m.id}`}
                      className={`camera-btn ${m.id === 'all' ? 'active' : ''}`}
                      style={{ textDecoration: 'none' }}
                    >
                      {m.label}
                    </Link>
                  ))}
                </div>
                <Link to="/viewer" style={{ color: 'var(--cyan-300)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  Full Viewer <ArrowRight size={13} />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FEATURES */}
      <section className="section">
        <div className="container">
          <div className="section-header center">
            <span className="badge blue">Platform Capabilities</span>
            <h2 className="section-title">Everything Anatomy Students Need in One Workspace</h2>
            <p className="section-subtitle">
              Designed like a commercial medical learning product — combining interactive 3D visualization, structured references, and active recall testing.
            </p>
          </div>

          <div className="features-grid">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <div key={f.title} className="glass-card interactive feature-card">
                  <div className="feature-icon">
                    <Icon size={22} />
                  </div>
                  <h3>{f.title}</h3>
                  <p>{f.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* LEARNING BENEFITS */}
      <section className="section">
        <div className="container">
          <div className="section-header">
            <span className="badge">Why 3D Learning Works</span>
            <h2 className="section-title">Explore the Human Body. Understand Every Structure.</h2>
            <p className="section-subtitle">
              Active spatial exploration helps students retain origins, insertions, pathways, and organ relationships dramatically faster than passive reading.
            </p>
          </div>

          <div className="benefits-grid">
            {BENEFITS.map((b) => (
              <div key={b.num} className="glass-card interactive benefit-card">
                <div className="benefit-num">{b.num}</div>
                <div>
                  <h3 style={{ fontSize: '1.08rem', marginBottom: 6 }}>{b.title}</h3>
                  <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>{b.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA BANNER */}
      <section className="section" style={{ paddingBottom: 40 }}>
        <div className="container">
          <div className="cta-banner">
            <span className="badge" style={{ marginBottom: 14 }}>Ready for Hackathon &amp; Classroom Demos</span>
            <h2 className="section-title" style={{ marginTop: 4 }}>
              Step Inside the Interactive 3D Lab
            </h2>
            <p className="section-subtitle" style={{ maxWidth: 560, margin: '0 auto 26px' }}>
              Launch the student dashboard, peel back anatomical layers in real time, quiz your knowledge, and bookmark high-yield structures.
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 14 }}>
              <Link to="/dashboard" className="btn btn-primary btn-lg">
                Open Student Dashboard <ArrowRight size={17} />
              </Link>
              <Link to="/muscles" className="btn btn-secondary btn-lg">
                <BookOpen size={17} /> Browse Muscle Library
              </Link>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
