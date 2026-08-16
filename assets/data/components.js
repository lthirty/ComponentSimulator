(function loadComponentCatalog(global) {
  "use strict";

  global.ComponentSimulatorData = {
    version: "P1-20260816.3",
    updatedAt: "2026-08-16",
    categories: [
      { id: "passive", name: "基础无源", icon: "RC", description: "用电压、电流、储能和频率关系建立基础直觉。" },
      { id: "converter", name: "数据转换", icon: "01", description: "理解模拟量与数字码之间的采样、量化和重构。" },
      { id: "analog-rf", name: "模拟 / 射频", icon: "RF", description: "观察增益、带宽、噪声与输出能力之间的权衡。" },
      { id: "microwave", name: "微波无源", icon: "µW", description: "从端口、功率和幅相关系理解高频无源器件。" },
      { id: "timing", name: "时钟", icon: "ƒ", description: "理解谐振、频率稳定度、负载和起振条件。" }
    ],
    evidenceLevels: {
      confirmed: { label: "确认事实", className: "evidence-confirmed" },
      general: { label: "通用原理", className: "evidence-general" },
      vendor: { label: "厂商标称", className: "evidence-vendor" },
      derived: { label: "推导结果", className: "evidence-derived" },
      model: { label: "行为模型", className: "evidence-model" },
      pending: { label: "待验证", className: "evidence-pending" }
    },
    components: [
      {
        id: "resistor",
        category: "passive",
        symbol: "R",
        nameZh: "电阻",
        nameEn: "Resistor",
        aliases: ["R", "阻值", "欧姆", "Ohm"],
        accent: "#d56535",
        summary: "限制电流、分配电压并把电能转换为热，是理解电路能量关系的起点。",
        purpose: "控制电流、电压和偏置，并在终端、衰减、采样与保护网络中建立可预测的电气关系。",
        stage: "电阻研究中",
        keySpecs: [
          { name: "阻值", symbol: "R / Ω", meaning: "电压与电流之比；决定相同电压下流过的电流。" },
          { name: "容差", symbol: "± %", meaning: "实际阻值相对标称值允许的偏差范围。" },
          { name: "额定耗散", symbol: "P₇₀ / W", meaning: "当前档案取数据手册 Standard operation 的 70 °C 额定耗散；Precision operation 为换取更低长期漂移会采用更低功率。" },
          { name: "最大工作电压", symbol: "Umax / V", meaning: "允许连续施加的最高直流或交流有效值电压；高阻值器件可能先受电压而不是功率限制。" },
          { name: "温度系数", symbol: "TCR / ppm·K⁻¹", meaning: "温度变化引起阻值变化的斜率范围；符号和线性程度需以具体型号为准。" },
          { name: "工作温度范围", symbol: "Tamb / °C", meaning: "环境温度允许范围；高于额定温度后通常必须按数据手册曲线降额。" },
          { name: "脉冲负载", symbol: "Ppeak(t) / J", meaning: "短脉冲能力必须同时核对峰值功率、脉宽、重复率、平均功率和脉冲峰值电压。" },
          { name: "稳定度与热路径", symbol: "ΔR/R · Rth", meaning: "长期漂移和温升受膜层温度、焊接、焊盘、铜皮、PCB 与环境散热共同影响。" }
        ],
        structure: {
          layers: ["保护涂层", "电阻材料", "端电极 / 引脚"],
          hotspots: [
            { name: "电阻体", note: "材料与几何尺寸共同决定标称阻值。" },
            { name: "端接区域", note: "连接电阻体与焊盘，也会引入寄生参数。" },
            { name: "保护层", note: "隔离环境影响并帮助器件承受装配过程。" }
          ]
        },
        experiment: {
          title: "欧姆定律与功耗实验",
          glyph: "Ω",
          status: "首个专项研究原型",
          description: "选择 Vishay 精密薄膜贴片电阻 Standard operation 档案，调整电压、阻值和环境温度，同时检查电流、实际功耗、温度降额、工作电压和 TCR 漂移上界。",
          inputs: ["厂商档案", "电压 V", "阻值 R", "环境温度"],
          outputs: ["电流 I", "功耗 P", "功率/电压利用率", "温漂估算"]
        },
        evidence: [
          { level: "general", title: "固定线性电阻基础与温度降额", note: "Vishay 应用笔记说明额定耗散、工作电压、热阻、膜层温度和典型降额关系。", sourceLabel: "Vishay · Basics of Linear Fixed Resistors", sourceUrl: "https://www.vishay.com/docs/28771/basics.pdf" },
          { level: "vendor", title: "MCS 0402 / MCT 0603 / MCU 0805 / MCA 1206 精密薄膜系列", note: "实验档案采用该正式数据手册 Standard operation 的阻值范围、P70、最大工作电压、温度范围和内部热阻；TCR 漂移上界以手册测试参考温度 20 °C 计算。页面版本核对日期为 2026-08-16。", sourceLabel: "Vishay datasheet · Document 28700", sourceUrl: "https://www.vishay.com/doc/?28700=" },
          { level: "vendor", title: "贴片电阻热管理", note: "总体热阻通常受 PCB、焊盘、铜皮、装配和环境影响，内部热阻不能直接替代器件到环境的热阻。", sourceLabel: "Vishay · Thermal Management in Surface-Mounted Resistor Applications", sourceUrl: "https://www.vishay.com/doc?28844=" },
          { level: "pending", title: "脉冲与浪涌模型", note: "当前只提示必须核对，尚未录入具体型号的单脉冲/重复脉冲曲线，不能用于判定脉冲安全。", sourceLabel: "Vishay · Pulse Load Handling", sourceUrl: "https://www.vishay.com/docs/28810/pulseloadhandling.pdf" }
        ],
        modelBoundary: "当前只计算线性、稳态、连续直流条件，并用 Vishay 28700 Standard operation 档案和 70 °C 至 125 °C 的线性降额关系做筛查。它不计算 PCB 到环境热阻、实际膜层温度、焊接缺陷、脉冲耐量、寄生参数、噪声和长期漂移，也不能把 Standard operation 的 P70 当作 Precision operation 功率，不能替代具体料号数据手册与实物温升验证。"
      },
      {
        id: "capacitor",
        category: "passive",
        symbol: "C",
        nameZh: "电容",
        nameEn: "Capacitor",
        aliases: ["C", "容值", "电荷", "RC", "MLCC"],
        accent: "#2d8f8a",
        summary: "以电场形式储存能量，并随频率改变阻抗，常用于滤波、耦合、去耦和定时。",
        purpose: "在电源和信号路径中提供储能、隔直、旁路、滤波与时间常数。",
        stage: "概览原型",
        keySpecs: [
          { name: "电容量", symbol: "C / F", meaning: "单位电压下可储存的电荷量，也是时间常数和容抗的核心参数。" },
          { name: "额定电压", symbol: "Vᵣ / V", meaning: "规定条件下允许施加的最高持续电压。" },
          { name: "等效串联电阻", symbol: "ESR / Ω", meaning: "损耗和发热的重要来源，会影响纹波与高频性能。" },
          { name: "自谐振频率", symbol: "SRF / Hz", meaning: "容性和寄生电感相互抵消的频率，越过后器件可能呈感性。" }
        ],
        structure: {
          layers: ["外部封装", "交错电极", "介质层"],
          hotspots: [
            { name: "介质", note: "材料决定介电常数、耐压、温漂和损耗趋势。" },
            { name: "内部电极", note: "有效面积与层数影响标称电容量。" },
            { name: "端电极", note: "连接 PCB，同时贡献 ESR 与寄生电感。" }
          ]
        },
        experiment: {
          title: "充放电与频率响应实验",
          glyph: "τ",
          status: "Phase 2 计划",
          description: "调整 R、C、输入阶跃和频率，观察时间常数、充放电曲线、容抗和截止趋势。",
          inputs: ["电阻 R", "电容 C", "频率 f"],
          outputs: ["时间常数 τ", "电压曲线", "容抗 Xc"]
        },
        evidence: [
          { level: "general", title: "RC 一阶响应与容抗", note: "首版按理想电容和线性电阻建立基础关系。" },
          { level: "pending", title: "MLCC 型号示例", note: "待补充直流偏压、温度特性和容差条件完整的数据手册。" }
        ],
        modelBoundary: "首版不把理想容值等同于工作电压、温度和频率下的有效容值，也不替代阻抗分析。"
      },
      {
        id: "adc",
        category: "converter",
        symbol: "ADC",
        nameZh: "模数转换器",
        nameEn: "Analog-to-Digital Converter",
        aliases: ["ADC", "模数", "采样", "量化", "ENOB", "SNR", "Nyquist"],
        accent: "#2168ed",
        summary: "在离散时刻测量模拟输入并映射为数字码，是模拟世界进入数字处理链路的入口。",
        purpose: "把电压、电流或射频/中频信号转换为可存储、传输和计算的离散样本。",
        stage: "概览原型",
        keySpecs: [
          { name: "采样率", symbol: "Fs / Sa·s⁻¹", meaning: "每秒采集的样本数量；不能单独证明可用模拟输入带宽。" },
          { name: "标称位数", symbol: "N / bit", meaning: "理想量化码的数量为 2ᴺ，不等同于动态有效位数。" },
          { name: "有效位数", symbol: "ENOB / bit", meaning: "由动态噪声和失真折算的有效分辨能力，依赖输入与测试条件。" },
          { name: "无杂散动态范围", symbol: "SFDR / dBc", meaning: "基波与最大杂散之间的幅度差，必须绑定频率和参考面。" }
        ],
        structure: {
          layers: ["采样保持", "量化核心", "数字编码 / 接口"],
          hotspots: [
            { name: "模拟前端", note: "输入带宽、驱动和采样网络共同影响进入量化器的信号。" },
            { name: "比较 / 量化阵列", note: "把连续幅度映射为有限数量的码级。" },
            { name: "时钟与数字接口", note: "时钟抖动、编码和数据链路影响样本可用性。" }
          ]
        },
        experiment: {
          title: "采样、量化与混叠实验",
          glyph: "▥",
          status: "Phase 3 计划",
          description: "调整输入频率、幅度、采样率和位数，对照模拟波形、采样点、量化码和混叠频率。",
          inputs: ["输入频率 Fin", "采样率 Fs", "位数 N", "输入幅度"],
          outputs: ["采样点", "量化码", "量化误差", "混叠示意"]
        },
        evidence: [
          { level: "general", title: "理想采样与均匀量化", note: "作为基础教学模型，不代表任一真实 ADC 的动态能力。" },
          { level: "pending", title: "高速 ADC 型号示例", note: "待绑定正式数据手册、输入频率、时钟和测试电路。" }
        ],
        modelBoundary: "采样率、模拟带宽、ENOB、SFDR 和输入频率彼此相关；首版不得由单个标称值外推系统能力。"
      },
      {
        id: "dac",
        category: "converter",
        symbol: "DAC",
        nameZh: "数模转换器",
        nameEn: "Digital-to-Analog Converter",
        aliases: ["DAC", "数模", "重构", "更新率", "SFDR", "ZOH"],
        accent: "#2f73c7",
        summary: "把数字码转换为模拟电压或电流，并通过保持、滤波和输出网络形成可用波形。",
        purpose: "在波形发生、通信、控制和测试系统中把数字样本重构为连续时间信号。",
        stage: "概览原型",
        keySpecs: [
          { name: "更新率", symbol: "Fs / Sa·s⁻¹", meaning: "每秒可更新的样本数量，不等同于输出模拟带宽。" },
          { name: "标称位数", symbol: "N / bit", meaning: "定义理想码级数量和理想量化步进。" },
          { name: "建立时间", symbol: "tₛ / s", meaning: "码跃迁后输出进入指定误差带所需时间。" },
          { name: "无杂散动态范围", symbol: "SFDR / dBc", meaning: "基波相对最大杂散的幅度差，依赖输出频率和工作模式。" }
        ],
        structure: {
          layers: ["数字接口 / 锁存", "电流源或电阻阵列", "输出与重构网络"],
          hotspots: [
            { name: "码字接口", note: "接收并同步待转换的数字样本。" },
            { name: "转换核心", note: "把码值映射为加权电流或电压。" },
            { name: "模拟输出", note: "承受建立、带宽、毛刺、负载和匹配影响。" }
          ]
        },
        experiment: {
          title: "码值、保持与重构实验",
          glyph: "⌁",
          status: "Phase 3 计划",
          description: "调整码值、位数、更新率和重构带宽，观察量化台阶、零阶保持和输出平滑趋势。",
          inputs: ["数字码", "位数 N", "更新率 Fs", "重构带宽"],
          outputs: ["模拟电平", "保持波形", "重构趋势", "镜像示意"]
        },
        evidence: [
          { level: "general", title: "理想量化与零阶保持", note: "只解释离散样本到连续时间输出的基础关系。" },
          { level: "pending", title: "高速 DAC 型号示例", note: "待绑定输出模式、负载、频率、时钟和测量参考面。" }
        ],
        modelBoundary: "提高更新率不能直接证明模拟输出带宽；真实结果还受转换核心、输出网络、封装和测量链路影响。"
      },
      {
        id: "amplifier",
        category: "analog-rf",
        symbol: "AMP",
        nameZh: "放大器",
        nameEn: "Amplifier",
        aliases: ["AMP", "PA", "LNA", "增益", "带宽", "P1dB", "噪声系数"],
        accent: "#9b5a28",
        summary: "从电源获取能量并受输入控制，在规定带宽、噪声和线性范围内提高信号幅度或功率。",
        purpose: "补偿链路损耗、驱动后级、改善接收灵敏度或提高射频输出功率。",
        stage: "概览原型",
        keySpecs: [
          { name: "增益", symbol: "G / dB", meaning: "输出与输入幅度或功率的比值，通常随频率、温度和工作点变化。" },
          { name: "工作带宽", symbol: "BW / Hz", meaning: "在规定增益平坦度、匹配或性能条件下可工作的频率范围。" },
          { name: "1 dB 压缩点", symbol: "P1dB / dBm", meaning: "增益相对小信号线性外推下降 1 dB 时的功率点。" },
          { name: "噪声系数", symbol: "NF / dB", meaning: "器件使信噪比恶化的程度，接收前端尤其关键。" }
        ],
        structure: {
          layers: ["输入匹配", "有源增益级", "偏置 / 输出匹配"],
          hotspots: [
            { name: "输入网络", note: "连接信号源并影响回损、噪声和稳定性。" },
            { name: "有源器件", note: "利用直流供电控制输出信号能量。" },
            { name: "输出网络", note: "影响功率传输、带宽、谐波和负载耐受。" }
          ]
        },
        experiment: {
          title: "增益、带宽与压缩实验",
          glyph: "△",
          status: "Phase 3 计划",
          description: "调整输入幅度、增益、带宽和输出限制，观察放大、衰减、削顶和压缩趋势。",
          inputs: ["输入幅度", "增益 G", "带宽 BW", "输出上限"],
          outputs: ["输出波形", "频响", "压缩提醒", "噪声示意"]
        },
        evidence: [
          { level: "model", title: "小信号增益与平滑压缩", note: "首版只用于解释趋势，不用于预测特定放大器。" },
          { level: "pending", title: "放大器型号示例", note: "待从正式规格书核对频段、增益、P1dB、NF 和测试条件。" }
        ],
        modelBoundary: "首版不包含稳定圆、负载牵引、记忆效应、热漂移、谐波平衡和真实 S 参数级联。"
      },
      {
        id: "waveguide-divider",
        category: "microwave",
        symbol: "÷",
        nameZh: "波导功分器",
        nameEn: "Waveguide Power Divider",
        aliases: ["功分", "波导", "Power Divider", "插损", "回损", "隔离度"],
        accent: "#167c91",
        summary: "在指定波导频段内把输入功率分配到多个端口，同时控制匹配、幅相一致性和端口耦合。",
        purpose: "为毫米波和微波链路提供功率分配、合成或多通道馈电。",
        stage: "概览原型",
        keySpecs: [
          { name: "工作频段", symbol: "fL–fH / Hz", meaning: "由波导尺寸、模式与结构共同限定的有效工作范围。" },
          { name: "插入损耗", symbol: "IL / dB", meaning: "相对理想分配以外的附加传输损耗，必须说明定义。" },
          { name: "回波损耗", symbol: "RL / dB", meaning: "端口反射程度的对数表示，依赖频率和参考阻抗/模式。" },
          { name: "幅相一致性", symbol: "ΔA / Δφ", meaning: "各输出端口之间的幅度与相位差异。" }
        ],
        structure: {
          layers: ["输入波导", "分支 / 匹配结构", "输出波导端口"],
          hotspots: [
            { name: "公共端口", note: "输入主模在此进入分配结构。" },
            { name: "分支区域", note: "几何尺寸决定匹配、带宽和分配关系。" },
            { name: "输出端口", note: "端口加工和负载影响幅相一致性及反射。" }
          ]
        },
        experiment: {
          title: "端口功率流实验",
          glyph: "Y",
          status: "Phase 4 计划",
          description: "调整输入功率、分配比、附加插损和频率，观察各端口功率及超出频段提醒。",
          inputs: ["输入功率", "分配比", "插入损耗", "工作频率"],
          outputs: ["端口功率", "理想分配", "附加损耗", "频段状态"]
        },
        evidence: [
          { level: "general", title: "功率守恒与理想等分", note: "二等分的理想每路功率为输入的一半，即约 −3.01 dB。" },
          { level: "pending", title: "波导功分器型号示例", note: "待核对波导型号、频段、法兰、插损和幅相一致性条件。" }
        ],
        modelBoundary: "首版不求解波导模式、电磁场、加工公差和高阶模，只显示端口级功率与幅相关系。"
      },
      {
        id: "balun",
        category: "microwave",
        symbol: "BAL",
        nameZh: "巴伦",
        nameEn: "Balun",
        aliases: ["Balun", "巴仑", "单端", "差分", "共模", "相位不平衡"],
        accent: "#7455b6",
        summary: "在平衡与不平衡端口之间转换信号，并可同时承担阻抗变换、共模抑制和相位分配。",
        purpose: "连接单端射频链路与差分 ADC、DAC、放大器或天线端口。",
        stage: "概览原型",
        keySpecs: [
          { name: "阻抗变比", symbol: "n²", meaning: "描述单端与差分端口阻抗之间的名义转换关系。" },
          { name: "插入损耗", symbol: "IL / dB", meaning: "信号通过巴伦后的附加损耗，必须区分测量定义。" },
          { name: "幅度不平衡", symbol: "ΔA / dB", meaning: "两路差分输出幅度之间的偏差。" },
          { name: "相位不平衡", symbol: "Δφ / °", meaning: "实际相位差相对理想 180° 的偏差。" }
        ],
        structure: {
          layers: ["单端端口", "耦合 / 变压结构", "差分端口"],
          hotspots: [
            { name: "不平衡端", note: "以共同参考地接收或输出单端信号。" },
            { name: "转换结构", note: "通过磁、电磁或传输线耦合建立幅相关系。" },
            { name: "平衡端", note: "提供等幅反相的差分信号，实际存在幅相误差。" }
          ]
        },
        experiment: {
          title: "单端与差分转换实验",
          glyph: "±",
          status: "Phase 4 计划",
          description: "调整变比、幅度误差和相位误差，对照单端输入、两路差分输出与共模分量。",
          inputs: ["输入幅度", "阻抗变比", "幅度误差", "相位误差"],
          outputs: ["差分波形", "共模分量", "幅度不平衡", "相位不平衡"]
        },
        evidence: [
          { level: "general", title: "理想等幅反相关系", note: "理想差分两路相位差约 180°，实际器件随频率偏离。" },
          { level: "pending", title: "宽带巴伦型号示例", note: "待绑定正式数据手册及端口阻抗、频段和参考面。" }
        ],
        modelBoundary: "首版仅解释端口级幅相和阻抗变比，不替代混合模 S 参数、共模抑制和版图级仿真。"
      },
      {
        id: "crystal",
        category: "timing",
        symbol: "XTAL",
        nameZh: "晶振",
        nameEn: "Crystal / Crystal Oscillator",
        aliases: ["晶体", "晶振", "XTAL", "Oscillator", "频偏", "负载电容", "相噪"],
        accent: "#4e6f8f",
        summary: "利用压电晶体的高 Q 谐振建立稳定频率；无源晶体与有源晶体振荡器需要明确区分。",
        purpose: "为数字系统、数据转换器、射频合成和测试链路提供频率或时钟参考。",
        stage: "概览原型",
        keySpecs: [
          { name: "标称频率", symbol: "f₀ / Hz", meaning: "在规定负载、温度和工作条件下定义的目标频率。" },
          { name: "负载电容", symbol: "CL / F", meaning: "晶体达到标称并联谐振频率时规定的外部等效负载。" },
          { name: "频率稳定度", symbol: "± ppm", meaning: "温度、电源、老化和负载等条件下的频率偏差范围。" },
          { name: "等效串联电阻", symbol: "ESR / Ω", meaning: "影响起振裕量和损耗的重要等效参数。" }
        ],
        structure: {
          layers: ["密封封装", "石英晶片 / 电极", "引脚与负载网络"],
          hotspots: [
            { name: "压电晶片", note: "机械谐振与电信号通过压电效应相互转换。" },
            { name: "电极", note: "激励晶片并连接外部振荡电路。" },
            { name: "封装与负载", note: "寄生和外部负载共同影响实际谐振条件。" }
          ]
        },
        experiment: {
          title: "等效 RLC 与负载频偏实验",
          glyph: "ƒ",
          status: "Phase 4 计划",
          description: "调整等效参数和负载电容，观察谐振曲线、频偏趋势与简化起振裕量提醒。",
          inputs: ["Lm / Cm / Rm", "静态电容 C0", "负载电容 CL"],
          outputs: ["谐振频率", "阻抗趋势", "负载频偏", "起振提示"]
        },
        evidence: [
          { level: "general", title: "Butterworth–Van Dyke 等效模型", note: "用于解释晶体的串联/并联谐振，不包含完整振荡器环路。" },
          { level: "pending", title: "低抖动时钟型号示例", note: "需先区分无源晶体、XO、VCXO、TCXO 与 OCXO。" }
        ],
        modelBoundary: "首版不根据简化 RLC 直接承诺相位噪声、抖动、牵引范围、温稳或长期老化性能。"
      }
    ]
  };
})(window);
