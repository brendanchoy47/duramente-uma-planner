local p={}

local event_data = {
  ["夜ふかし気味で……"] = "体力-10、ランダムでやる気ダウンになる",
  ["お肌の調子が……"] = "気ダウンになる",
}

local event_data_ch = {
  ["夜ふかし気味で……"] = "体力-10、随机干劲下降",
  ["お肌の調子が……"] = "干劲下降",
}

p["替换选项1文本"]=function(frame)
	local text = frame.args["text"]
	
	if event_data[text] then
		frame:callParserFunction{name='#vardefine',args={'选项1效果',event_data[text]}}
	else
		frame:callParserFunction{name='#vardefine',args={'选项1效果',nil}}
	end
	
	if event_data_ch[text] then
		frame:callParserFunction{name='#vardefine',args={'选项1效果中文',event_data_ch[text]}}
	else
		frame:callParserFunction{name='#vardefine',args={'选项1效果中文',nil}}
	end
	
	return
end

return p