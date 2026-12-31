import { Subflow, wfa } from '@servicenow/sdk/automation'
import { Record, StringColumn } from '@servicenow/sdk/core'

export const publish_record_to_confluence = Subflow(
    {
        $id: Now.ID['fe3987e01beb648098a9aecb74ae57dc'],
        name: 'Publish Record to Confluence',
        internalName: 'publish_record_to_confluence',
        description:
            'Convenience subflow that chains Get Publishing Context, Build Page Content, and Publish Page to Confluence for a single record',
        runAs: 'system',
        masterSnapshot: 'ffa683e8b9ac41438890eeb30cdd8960',
        status: 'published',
        inputs: {
            source_record_id: StringColumn({
                label: 'Source Record ID',
                mandatory: true,
            }),
            source_table: StringColumn({
                label: 'Source Table',
                mandatory: true,
            }),
            publishing_definition: StringColumn({
                label: 'Publishing Definition',
                mandatory: true,
            }),
        },
        outputs: {
            page_id: StringColumn({
                label: 'Page ID',
            }),
            error_message: StringColumn({
                label: 'Error Message',
            }),
            page_url: StringColumn({
                label: 'Page URL',
            }),
            status: StringColumn({
                label: 'Status',
            }),
        },
    },
    (_params) => {
        const actionInstance_1 = wfa.action(
            '92ab7f50224162530d3ae1b644c674f7',
            {
                $id: Now.ID['60f679c1bd9a8e23b9c4a2f50b7287ba'],
                annotation: 'Resolve publishing definition and determine operation',
                uuid: 'cfb938b3-eec4-4650-85a2-c6b6da25f4e3',
            },
            {
                publishing_definition: wfa.dataPill(_params.inputs.publishing_definition, 'string'),
                source_record_id: wfa.dataPill(_params.inputs.source_record_id, 'string'),
                source_table: wfa.dataPill(_params.inputs.source_table, 'string'),
            }
        )
        wfa.flowLogic.if(
            {
                condition: `${wfa.dataPill(actionInstance_1.operation, 'string')}=skip`,
                annotation: '',
                $id: Now.ID['7a7183a04c798a80dee8f757f89a5c40'],
                uuid: '09d898d9-d801-44c6-8fff-baf08185709c',
            },
            () => {
                wfa.flowLogic.assignSubflowOutputs(
                    {
                        $id: Now.ID['2aedf075089378657667b721b137106e'],
                    },
                    _params.outputs,
                    {
                        page_id: '',
                        page_url: '',
                        status: 'skipped',
                        error_message: 'Operation determined as skip - no publish needed',
                    }
                )
                wfa.flowLogic.endFlow({
                    annotation: '',
                    $id: Now.ID['81866944246c631e975a07e2f3f26612'],
                })
            }
        )
        const actionInstance_5 = wfa.action(
            'a0b4259563a34e057fbc4b24b068e24a',
            {
                $id: Now.ID['43c3ebe62a42d9f1daf4fa2d9d46d446'],
                annotation: 'Build ADF document from content blocks or template',
                uuid: 'acc2853c-f570-486c-a40c-f41acf6779f2',
            },
            {
                publishing_definition: wfa.dataPill(_params.inputs.publishing_definition, 'string'),
                source_record_id: wfa.dataPill(_params.inputs.source_record_id, 'string'),
                source_table: wfa.dataPill(_params.inputs.source_table, 'string'),
            }
        )
        const actionInstance_6 = wfa.action(
            '795b189b96b34868ebfae23fe841facf',
            {
                $id: Now.ID['e83aeba02ac94546aba8e06c52e7f06d'],
                annotation: 'Create or update Confluence page',
                uuid: '91dba1ff-d972-471f-bd34-ccd44a0f0366',
            },
            {
                cloud_id: wfa.dataPill(actionInstance_1.cloud_id, 'string'),
                space_id: wfa.dataPill(actionInstance_1.space_id, 'string'),
                page_title: wfa.dataPill(actionInstance_1.page_title, 'string'),
                adf_content: wfa.dataPill(actionInstance_5.adf_content, 'string'),
                operation: wfa.dataPill(actionInstance_1.operation, 'string'),
                existing_page_id: wfa.dataPill(actionInstance_1.existing_page_id, 'string'),
                current_version: wfa.dataPill(actionInstance_1.current_version, 'string'),
                parent_page_id: wfa.dataPill(actionInstance_1.parent_page_id, 'string'),
                version_message: '',
                publishing_definition: wfa.dataPill(_params.inputs.publishing_definition, 'string'),
                source_record_id: wfa.dataPill(_params.inputs.source_record_id, 'string'),
                source_table: wfa.dataPill(_params.inputs.source_table, 'string'),
            }
        )
        wfa.flowLogic.assignSubflowOutputs(
            {
                $id: Now.ID['583850d28d89e5c1c54b1bea94fa18d1'],
            },
            _params.outputs,
            {
                page_id: wfa.dataPill(actionInstance_6.page_id, 'string'),
                page_url: wfa.dataPill(actionInstance_6.page_url, 'string'),
                status: wfa.dataPill(actionInstance_6.status, 'string'),
                error_message: wfa.dataPill(actionInstance_6.error_message, 'string'),
            }
        )
    }
)
Record({
    $id: Now.ID['0cc529bffe4702442d8a4e9d4a1d1f65'],
    table: 'sys_flow_cat_variable_model',
    data: {
        id: 'ffa683e8b9ac41438890eeb30cdd8960',
        name: 'Publish Record to Confluence',
    },
})
Record({
    $id: Now.ID['c182bfabbc32f727f00bae267163c8cf'],
    table: 'sys_hub_action_instance_v2',
    data: {
        action_type: '92ab7f50224162530d3ae1b644c674f7',
        action_type_parent: '3d3342eac1cbc770b1f30cb421866ad2',
        comment: 'Resolve publishing definition and determine operation',
        compiled_snapshot: '92ab7f50224162530d3ae1b644c674f7',
        flow: 'ffa683e8b9ac41438890eeb30cdd8960',
        order: '1',
        ui_id: 'cfb938b3-eec4-4650-85a2-c6b6da25f4e3',
        values: 'H4sIAAAAAAACCu1TTW/aQBD9K2jPlmWMzRpuUVCkSm1ThSiXKLLG6zWstP7ofpBQxH/vrG0MbVEo5+S4M29m3pt987wjFZSczEljMyn0WlSrNOeFqIQRdUU8sgFpXX630zYrZP3qn0Xu94jNhW4kbJ+uKGlA4XzDFZnvCFsLmStekfnzi0dEjj2ihNIgDqMoiFk0hgiCJAmTeJbFNGY0nmALCRmXCP0xDBktThVcEGi2jUtrozDVv7/2LZeHYK1yR3HsEf5meJVz5FaA1NwjJVQ5mFptydwoiwHFIb+v5HZA4EyDzYjDvmnxC8dFgcMVHMUy3uWGZ9qvsQsXCzCAPCwzVvVQtq4F47pbE4oBK83taawD3DetxLbEQCYP1bW0ZfW92woZGhx+DSNWIwneOJ2OeS+jWK7r14cDyztRtSvpk7JmIIcXGFxcZo3jsyNc8hIbpSU0jVt/o+qNaIuRS+mvJD585xMcqsWq8oE54j6uFfw7jC/a8BMo4VR8wzZYjDTF4x9/t/eI3upbCVof1eFa05/Wceu09qrSbjGuhCnRmBscueG9gL03nIWurcIvUZyhBVK05LmL+Bv0/jGcRV+6AxplUxpGccJpECWM8SzKApoVNIZJEsyikztYtv1HD23/0ZfF8QTOiLnG/eGn+z+m+7v1veP8FvBfrj8iLzk+jnhBZ2E2meZo/fEsGCcwDqaTgMb5LKT5v45/7GmeJ3+N0yefTv8QTn/5DfQ4W8EACQAA',
    },
})
Record({
    $id: Now.ID['87ddfd23a2644d1093c8a78378926ff0'],
    table: 'sys_hub_action_instance_v2',
    data: {
        action_type: 'a0b4259563a34e057fbc4b24b068e24a',
        action_type_parent: 'f64a47997869d047cd8efd0424148add',
        comment: 'Build ADF document from content blocks or template',
        compiled_snapshot: 'a0b4259563a34e057fbc4b24b068e24a',
        flow: 'ffa683e8b9ac41438890eeb30cdd8960',
        order: '5',
        ui_id: 'acc2853c-f570-486c-a40c-f41acf6779f2',
        values: 'H4sIAAAAAAACCu1TTW/bMAz9K4HOhmHHH5lzGxoUGLCtQ1P0UhSGJFOJAPljkpw2C/LfR9mOk21Bs5zbo8hH8j3q8WlHKloCmZOmZUqataxWeQFCVtLKuiIe2VDVuvxuZ1omVP3in0Xu94gtpGkU3T5eUdJQjfMtaDLfEb6WqtBQkfnTs0dkgT0AeBRHIaMQiCwJkyDgYZwBYzxOYhABtlCUgULoj3HIZHGq4IJAu21c2liNqeH9dWi5PARrXTiKoUfg1UJVAHITVBnwSEmrgtpab8nc6hYDGmhxV6ntiMCZFpsRh3018heOiwOHE4BiOfS58ZkPa+zDYkEtRR4tt60eoHxdSw6mXxOKoa2yN6exHnDXdBK7EkuZOlTXqi2r7/1WyNjg8GsYaQ2SgMbpdMwHGWK5rl/uDyxvZdWtZEiqmlM1vqjFxbHWOj47AgpKbJSXtGnc+htdb2RXjFxKf6Xw4Tuf4FAjV5VPuSPu41qpf4vxRRd+pFo6Fd+wDRYjTfnwx9/tPWK25kZRY47qcK35z9Zx67UOqvJ+Ma6Ea9nYzzhyA4OAvTeehalbjV+igaMFcrTkuYv4G/T2MZxFX7qDIkppkDFImbuIIEtnYSioiKJYRDORhid3sOz6T+67/pMvi+MJnBFzjfunH+5/n+7v1/eG8zvAf7n+iLzkeFZAkswg4dO0yOI4ZSwTURBN42AWxp/E7F/HPww0z5O/xunRh9PfhdOffwPo25kRAAkAAA==',
    },
})
Record({
    $id: Now.ID['952ffcde9f1af452a3ed6576a1e27154'],
    table: 'sys_hub_action_instance_v2',
    data: {
        action_type: '795b189b96b34868ebfae23fe841facf',
        action_type_parent: '63bcad98b9347be9bde4e932f9222cf5',
        comment: 'Create or update Confluence page',
        compiled_snapshot: '795b189b96b34868ebfae23fe841facf',
        flow: 'ffa683e8b9ac41438890eeb30cdd8960',
        order: '6',
        ui_id: '91dba1ff-d972-471f-bd34-ccd44a0f0366',
        values: 'H4sIAAAAAAACCu2ZS0/jSBDHv0rkM4n6/eA2gkVaaWcZDWguo1HUXd0Nlhw76wcDi/ju206c4JAMGZPbJifkStXfVeX62S78/TnJzcwn5wlkReOmqUvOkgeTNa3p+RmC1VRZOvYe2JgJjsaKGzIGYYUzhAfm6WQV+fISY11azTPz9O0AibkpY0q1L5Pz5wTu08yVPk/Ov/84S2J65wl1QUrKFePGCMm9owCUBGOwFZIIGSUyY30WXS9a3dGfl9G0XWb9NG8tVV2m+V13/FcXeLMyFqVrE8FniX+sfe58zCCYrPJnyczkztRF+ZSc12UTDaU37jrPntYe92leR7Gk9X2s0n/j6Rhq/YKPJYFf/rY+nHbNW5rDpalNzKOBuik7V7gvUvDVshnOB9Nk9UXftnS4ntdpkS9DamOzVXSRNbP872UjkrXA6lpFS1PFJPy8rbPNvCsj3NwXP7+usrxK80VLuh+zAky2PjJ1bJxt6jaf58RnfhaFpjMzn8d2Tudl8ZAugmMus8ldFg8mISt+xpNW6V0+MdAmPoltNZOraL9cmL+ZMm2r+BxlYnBMM73duHYvZ0n1VF1kpqpeq4ttnf7TtLkta+2qmi4b04ZAmc7rT/GUD74r4OVszUM1N/GKfISHVeQBPGxI7OPBaeU4AcYIYO+0k5QoRUBgTbmnBPV4uGl1N3jolTmEB3Li4ch4mJs7P63TOjZvMBGvsQcw8UZkHxVIYB/jJfVUM2MCZg4BEzZ455ChokfFl6g8uu1K21XuEDLoiYwjI8O4MIUir9tG9NEwAERxCuPAJRozJWBsGIqHDBsIQkodyKQXvJuND6nsgwM7TALFRAbGvMOeKeQIWEGkUxyC7sHx6fJqdLGubmfJQ/BgJzyODI8insos2jj4ubEOPeCxsamxDwzrKcKMEiqZl0R5RVBgQXtKKcMc+mBc9+raUeoQKPgJiiODwj+mVb1Iun3P+MiW8VbhAER2Su1/vyLcCxG0UDgu3VYzzBh4GvcOJ6VVPVL+6PRHixet/vaxow1DuBHvc9NZTuD8j8CBpixb9wdfVh96prwROOSfVjuU9lHjAVlOFHXCchewQlhhSahGVFsudJ+ai6X86Nu60l+2YAgz8sTM8a3ui3n58KNmM/6gFX5LaB8wYLULgXNJgGivmRWM0OCV0IC48mZjjV/wsvWQ2Sp/CC7qhMux4dLdV6czX1VxZnq8bA/+76wU1BopkQJwzsSFW0kNggISDLCmiPUmuLvVjz6vz/zLlIbMsD7N8NHd8hubpdV9m3bsU5qnWwt41dg298lOz933+P0he1mI929NAgMmEQ4CAmEiSI2Qj3+V7a/XX9YnGV32K9hT4KCPeugExtF91iuaMl6S0kMcgrdvQ6sBf+v0Pg47vfeuz8gA5VQRbLE3FAwYYgmnlEUsoq3/0W6hP/q60N/8eLddzKD5x6f5P9L5X7bvndlfOPzW3L967v1QrTgyzHIaN4KgKJKYG8EcaK2dBKq2Z/62S3N38oNmnZxm/Thm/cd/PTc6rdQkAAA=',
    },
})
Record({
    $id: Now.ID['c010bb93f5d08c3cf5c058c85f304513'],
    table: 'sys_hub_flow_logic_instance_v2',
    data: {
        block: '17a0d2c53bba4710c3a8f7c643e45abd',
        flow: 'ffa683e8b9ac41438890eeb30cdd8960',
        logic_definition: 'df4e1945c3e232002841b63b12d3ae3e',
        order: '3',
        outputs_assigned: 'page_id,page_url,status,error_message',
        parent_ui_id: '09d898d9-d801-44c6-8fff-baf08185709c',
        ui_id: '07e8e034-96b1-44a9-bc83-1a2f6d6e4fac',
        values: 'H4sIAAAAAAACCu1WXU/bMBT9K5GfuypJ0zTpG4IhIcGYgPEyTdWNfdNaOE5mO2Ud4r/vmqRt+NgDQ3uCt/jY1/eck3Oj3LG6dU3r7FV9YK1cajb/fsc0VMjmrIElLqRgI7YG1XqEHoW0jYLN9R7hK6mEQV/6Y0RFhqodGja/Y1LTgwZ1KvXNS4fp8jkrRByHYToJQ0BeRNNpmBQJD9NMzPIo4zOqUlCgoqNfiVFwckTIM4pu03jAOiP1sl+f9mWXW7A2whOLRgx/OdQCqX8JyuKIVaAFuNpsdohBEOda7YEVyelUVPDLyt/ULwn9uRJJEe/t2C0XvVUdXB6BAyLScteanXO15Gg7LwSW0Cp3OMS6A+eNk7XuShwUaltdq7bSXzoj2O6CwZtpLZHAxgv1zHsZ5eWqvr3YsjyW+sGTflPVHNRuBY6cK1rn+dwxVFjRRYsKmob8XDSmXsuHYuJSjZeKFuNS1bfU1GdpDNwTH5OvMD4m/OgBvgYjvYozuoaKiaa8evTy7kfMbuyhAmv36sjWxc/Wc+u09qoWnTG+hBvZuANqucZewP3ocZZbo/53mNMyFGleiChKpnyW8izNZ1kiUgE4yUQyfRrmbxenT9LckXxNnOOPOL+3OFsHrrWDMNsbSe3F80zvN94a7cm0BJ7mcYEYFrmANEtmeV5mZRhFeRHHg2hfbuk9pfuaWE8+Yv3eYo3G1GZRobX0JRyk+5wogGcZCB/ZSmoUAdjAhzv4FOg6aNpCSbsKNKJ4aQz+4Ya3zksYFQVAzDHGLMRwOk15QbMTZSBoK88H8/LZ6w7Odrr/Ysdrpif5mJ73MT0+btr/wnd2rvvOO8e5tETwymMng3NiQyGTfAjd1ubGS9tj938ACepZ5yAMAAA=',
    },
})
Record({
    $id: Now.ID['fffdeeea6ee269a711af36b8a31c71cd'],
    table: 'sys_hub_flow_logic_instance_v2',
    data: {
        block: '1ba0d2c53bba4710c3a8f7c643e45abf',
        flow: 'ffa683e8b9ac41438890eeb30cdd8960',
        logic_definition: 'd176605ea76103004f27b0d2187901c7',
        order: '4',
        parent_ui_id: '09d898d9-d801-44c6-8fff-baf08185709c',
        ui_id: '68ff059e-b614-4b39-8618-f2ceab9157ca',
        values: 'H4sIAAAAAAAA/6tWyi8tKSgtKQ7JdywuzkzPU7KKjtVRyswDiUHYZYlFmYlJOalQbkpqcmZxZn5eCEjME0ldSmVeYm5mMrJQeX5RdlpOfjlCrBYAD1ouqHEAAAA=',
    },
})
Record({
    $id: Now.ID['d33d16b24012717f8b71d986ba20fc88'],
    table: 'sys_hub_flow_logic_instance_v2',
    data: {
        block: '6fa0d2c53bba4710c3a8f7c643e45ac4',
        flow: 'ffa683e8b9ac41438890eeb30cdd8960',
        logic_definition: 'df4e1945c3e232002841b63b12d3ae3e',
        order: '7',
        outputs_assigned: 'page_id,page_url,status,error_message',
        ui_id: '2f94b4ad-b305-4a6b-89a2-190f1b5522db',
        values: 'H4sIAAAAAAACCu1XTU/jMBT8K8jntnLSJE16Q7BISLCsgOWyWkXPHykWzsfaTqFb9b/vM0lKAe2h9Ai3euJ5b2aaqdQ1qVvXtM7e1sfWqkVF5r/WpIJSkjlpYCFzJciILEG3Hlmvs0AwCIpiLLJZOI5mQTFmYhqNORdRBLSg0ySZ9MTNBqlC2UbD6u7jE/i90sJIL+33CEUZVOekIfM1URV+qEBfqOoBh7+7jOLnhIkwpDSZUgqSsyCOacQiTpNUzLIg5TNkaWBS49UfuPbo/BSRdxG4VeMB64yqFv35oqfdDGBthBcWjIh8crISEvcXoK0ckRIqAa42qy1iJIirSr8A92inc1HCk1V/cV9E/b1CoiMuu2fbY95H28HFKThAIS13rZFDGLXi0nZZCFlAq93JLtZduGqcqquO4oDpgV3rtqy+d0GQ7YDhm0SktShCNt6oV97bKG7u68frQeWZqp4z6R/qmoPensBhcqx1Xs+aSC1LHJSX0DSYZ96YeqmeyailnCw0HiaFrh9xqX9XJ8C98AnmCpMzxE+f4Tswyru4xDFIRpnq9tWXtxkRu7InGqx9cYex5n9ar63z2rvKu2A8hRvVuGNcuZS9gc3odVdaoz9YFmQe2pZhxKF1SQoqkoyJIIhiPkt4mmSzNBKJADlNRRS/rcvP64s3feli2Kcw4VdhPlthrAPX2v3r0vEOKMvOgEOrMo0L4EkWMikpywQkaTTLsiItaBBkLAx3qnIz2H1rf5+aTL9q8tlqIo2pTV5Ka/GXdf+2vKIfUJr3cw7tDg0YAwi5DGVKJY3jhDPsUZCCwEdZttOdb3750eU2g/9Es0+Toq8mfY4m+det8n9wujiX/eZt4lxZFHjrsfOde2KFL5niu9BjbR68tRds8w+NIXbZPg0AAA==',
    },
})
Record({
    $id: Now.ID['5e1e35d64f9cc37938310685fd5a9e4a'],
    table: 'sys_hub_flow_logic_instance_v2',
    data: {
        block: '57a0d2c53bba4710c3a8f7c643e45ab9',
        flow: 'ffa683e8b9ac41438890eeb30cdd8960',
        logic_definition: 'af4e1945c3e232002841b63b12d3ae3e',
        order: '2',
        ui_id: '09d898d9-d801-44c6-8fff-baf08185709c',
        values: 'H4sIAAAAAAACCu1Vy27bMBD8lYJn26Betuxb4CBAgLQBmiCXNhBWJGUToUWVpOyogv+9S0m2g8ZF0sexN3G4j5nVjtQSXbuqdvZeX1grVyVZfHkcEVl6DJ9bUsJGkAVhuuTSSV2SEdmCqj3WtqzI51GaR2MhWDyOpwkdpwmEYzbNpxzCpIhFNNGVMOBT9/uvNaURt0+ywjJc2kpB8/BvqrG1VNyIQUAFBnk7Ycii/elKcmw2h6RIApqwKJxGIaVhGgf5NMqDkEcg4ikWVJALhaHLF8rPDMM1lYesM7JcDeebIfXuAGrDPZWQjoh4dqLkAkkUoKwYkQ2UHJw2DVk4UyNgBPDbUjXHiLUsHVYjPvbZyu/CV6LURxYCdTHR3x6P2TDaHi4uwQFSqZmrzRDK1loyYfuJcFFArdzyJdYH3Fadyi7FQa4O2VrVm/JTPwxyLHB4k4jUFkmIyiv13Achxd1a7z4fWF7JspvKcKk0A3U8gcPZ5bXzfFoilNhgoWwDVYUTzSqjt7JLRi6byUrhYVIovcOmfosnwDzxCQ4WJleIX3bwAxjpVXzEMpiMu2Azy4ysDtq65mQ/IraxSwXWnjTicLNvtWfYKx60Zf14fEpX6AIbb8UgYz9qiWd1o1eSXZfWAcq+a+y1X8EZzII0Ahqz2TyFlHIh0mKWzIoUl5PFlAyrWlAogjkLzq8qRGfWMuuAk1Ffm428bZF39H1lkQ/95v+a0e+4JXjDLQPyLrskyX+3/LVbPM0crGRZ93/Acv6D9Yd2GYZ+JYXiZ1fonJ8e/U73rI5vg0mLafceuz78tvxFgyvnXXeCdto8edknbP8DoKYpigAHAAA=',
    },
})
Record({
    $id: Now.ID['ebc351e8aaf6bf72e2d9d876858c8fe6'],
    table: 'sys_flow_subflow_plan',
    data: {
        plan: 'com.snc.process_flow.engine.ProcessPlan@7ae69ab3',
        plan_id: 'fe3987e01beb648098a9aecb74ae57dc',
        snapshot: 'ffa683e8b9ac41438890eeb30cdd8960',
        sys_domain: 'global',
    },
})
