#include "common.glsl"
struct Inst{ vec4 r0,r1,r2; vec4 p0,p1,p2; vec4 col; };
struct Draw{ int mat; float glow; float a,b; };
struct Mat{ vec4 color; vec4 emis; vec4 p0; vec4 p1; vec4 c1; vec4 c2; vec4 rep; }; // p0: rough,metal,envI,day  p1: alphaTest,pulse,kind,pattern  c1.w flags
layout(std430,binding=0) readonly buffer B0{ Inst inst[]; };
layout(std430,binding=1) readonly buffer B1{ Draw draws[]; };
layout(std430,binding=2) readonly buffer B2{ Mat mats[]; };
#define K_STD 0
#define K_ROAD 1
#define K_CONC 2
#define K_GRASS 3
#define K_GLOW 4
#define K_SIGN 5
#define K_LTEXT 6
#define K_STAY 7
#define K_PYLON 8
#define K_TROP 9
#define K_BOLT 10
#define K_HOUSE 11
#define K_FAC 12
#define K_LEAF 13
#define K_BARK 14
#define K_NET 15
#define K_TENT 16
#define K_WHEELL 17
#define K_COASTER 18
#define K_FLAG 19
#define K_BIRD 20
#define K_PAINT 21
#define K_GLASS 22
#define K_LAND 23
#define K_TAIL 24
#define K_HEAD 25
#define F_DOUBLE 2
#define F_LAMBERT 8
#define F_VCOL 16
