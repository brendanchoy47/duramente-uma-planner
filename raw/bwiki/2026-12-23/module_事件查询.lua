local p={}
-- local d = require('模块:事件数据库')
-- local d_fan = require('模块:事件繁中数据库内容')
-- local d_jian = require('模块:事件简中数据库内容')

p["事件所属"]=function(frame)
	local id=frame.args["id"]
	if(tonumber(id) < 501100000)then 
		d_data = require('模块:事件数据库')
	else 
		d_data = require('模块:事件数据库2')
	end
	local data=d_data.single_mode_story_data
	local fan_name = require('模块:事件繁中数据库内容').text_data_181
	local jian_name = require('模块:事件简中数据库内容').text_data_181
	for i,v in pairs (data) do
		if(v.story_id == id or v.short_story_id == id)then
			if(v.card_chara_id ~= '0')then
				if(v.card_id ~= '0')then
					frame:callParserFunction{name='#vardefine',args={'类型','衣装特有'}}
					frame:callParserFunction{name='#vardefine',args={'特有id',v.card_id}}
					break
				else
					frame:callParserFunction{name='#vardefine',args={'类型','角色通用'}}
					frame:callParserFunction{name='#vardefine',args={'角色id',v.card_chara_id}}
					break
				end
			elseif(v.support_card_id ~= '0')then
				frame:callParserFunction{name='#vardefine',args={'类型','支援卡特有'}}
				frame:callParserFunction{name='#vardefine',args={'支援卡id',v.support_card_id}}
				break
			elseif(v.support_chara_id ~= '0')then
				frame:callParserFunction{name='#vardefine',args={'类型','支援角色通用'}}
				frame:callParserFunction{name='#vardefine',args={'支援角色id',v.support_chara_id}}
				break
			else
				frame:callParserFunction{name='#vardefine',args={'类型','通用'}}	
				break
			end
			
		end
	end
	for j, name in pairs(fan_name)do
		if id == name.index then
			frame:callParserFunction{name='#vardefine',args={'繁译名',name.text}}
			break
		end
	end
	for k, jname in pairs(jian_name)do
		if id == jname.index then
			frame:callParserFunction{name='#vardefine',args={'简中名',jname.text}}
			break
		end
	end
end

return p