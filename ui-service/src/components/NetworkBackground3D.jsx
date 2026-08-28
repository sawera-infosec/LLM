import React, { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Points, PointMaterial, Sphere, Line } from '@react-three/drei';
import { EffectComposer, Bloom, Noise } from '@react-three/postprocessing';
import * as random from 'maath/random/dist/maath-random.esm';
import * as THREE from 'three';

const AICore = () => {
  const coreRef = useRef();
  
  useFrame((state) => {
    if (coreRef.current) {
      coreRef.current.rotation.x = state.clock.elapsedTime * 0.2;
      coreRef.current.rotation.y = state.clock.elapsedTime * 0.3;
      const scale = 1 + Math.sin(state.clock.elapsedTime * 2) * 0.05;
      coreRef.current.scale.set(scale, scale, scale);
    }
  });

  return (
    <Sphere ref={coreRef} args={[0.8, 64, 64]}>
      <meshStandardMaterial 
        color="#3b82f6" 
        emissive="#3b82f6" 
        emissiveIntensity={2} 
        wireframe={true} 
        transparent 
        opacity={0.3} 
      />
    </Sphere>
  );
};

const NeuralNetwork = () => {
  const pointsRef = useRef();
  
  // Generate outer shell particles
  const particles = useMemo(() => {
    return random.inSphere(new Float32Array(1500), { radius: 2.5 });
  }, []);

  useFrame((state, delta) => {
    if (pointsRef.current) {
      pointsRef.current.rotation.x -= delta / 15;
      pointsRef.current.rotation.y += delta / 20;
    }
  });

  return (
    <group ref={pointsRef}>
      <Points positions={particles} stride={3} frustumCulled={false}>
        <PointMaterial
          transparent
          color="#8b5cf6"
          size={0.015}
          sizeAttenuation={true}
          depthWrite={false}
          opacity={0.8}
        />
      </Points>
    </group>
  );
};

const MouseParallax = () => {
  useFrame((state) => {
    const targetX = (state.pointer.x * Math.PI) / 8;
    const targetY = (state.pointer.y * Math.PI) / 8;
    
    state.camera.position.x += (targetX - state.camera.position.x) * 0.02;
    state.camera.position.y += (targetY - state.camera.position.y) * 0.02;
    state.camera.lookAt(0, 0, 0);
  });
  return null;
};

const NetworkBackground3D = () => {
  return (
    <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', zIndex: 0, pointerEvents: 'none' }}>
      <Canvas camera={{ position: [0, 0, 4] }}>
        <color attach="background" args={['#000000']} />
        <fog attach="fog" args={['#000000', 2, 6]} />
        <ambientLight intensity={0.2} />
        
        <AICore />
        <NeuralNetwork />
        <MouseParallax />

        <EffectComposer disableNormalPass>
          <Bloom luminanceThreshold={0.2} mipmapBlur intensity={1.5} />
          <Noise opacity={0.05} />
        </EffectComposer>
      </Canvas>
    </div>
  );
};

export default NetworkBackground3D;
